from flask import Flask, request, jsonify, send_from_directory, send_file
from flask_cors import CORS
import sqlite3
import os
import uuid
from datetime import datetime
from werkzeug.utils import secure_filename

app = Flask(__name__, static_folder='public', static_url_path='')
CORS(app)

DB_PATH = 'orders.db'
UPLOAD_FOLDER = 'uploads'
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# ─── DATABASE ────────────────────────────────────────────────────────────────

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_db():
    conn = get_db()
    conn.executescript('''
        CREATE TABLE IF NOT EXISTS orders (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            customer_name TEXT NOT NULL,
            payment_status TEXT DEFAULT 'pending',
            notes       TEXT DEFAULT '',
            created_at  TEXT DEFAULT (datetime('now')),
            updated_at  TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS order_items (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id     INTEGER NOT NULL,
            product_name TEXT NOT NULL,
            quantity     INTEGER DEFAULT 1,
            size         TEXT DEFAULT '',
            unit_price   INTEGER DEFAULT 0,
            FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS order_images (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id     INTEGER NOT NULL,
            filename     TEXT NOT NULL,
            original_name TEXT DEFAULT '',
            FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
        );
    ''')
    conn.commit()
    conn.close()

init_db()

# ─── HELPERS ─────────────────────────────────────────────────────────────────

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def get_order_full(conn, order_id):
    order = conn.execute('SELECT * FROM orders WHERE id = ?', (order_id,)).fetchone()
    if not order:
        return None
    items = conn.execute('SELECT * FROM order_items WHERE order_id = ?', (order_id,)).fetchall()
    images = conn.execute('SELECT * FROM order_images WHERE order_id = ?', (order_id,)).fetchall()
    
    total = sum(item['unit_price'] * item['quantity'] for item in items)
    
    return {
        'id': order['id'],
        'customer_name': order['customer_name'],
        'payment_status': order['payment_status'],
        'notes': order['notes'],
        'created_at': order['created_at'],
        'updated_at': order['updated_at'],
        'total_price': total,
        'items': [{'id': i['id'], 'product_name': i['product_name'],
                   'quantity': i['quantity'], 'size': i['size'],
                   'unit_price': i['unit_price']} for i in items],
        'images': [{'id': img['id'], 'filename': img['filename'],
                    'original_name': img['original_name'],
                    'url': f'/uploads/{img["filename"]}'} for img in images]
    }

# ─── STATIC FILES ────────────────────────────────────────────────────────────

@app.route('/')
def index():
    return send_file('public/index.html')

@app.route('/uploads/<filename>')
def uploaded_file(filename):
    return send_from_directory(UPLOAD_FOLDER, filename)

# ─── STATS ───────────────────────────────────────────────────────────────────

@app.route('/api/stats/monthly', methods=['GET'])
def monthly_stats():
    conn = get_db()
    month = datetime.now().strftime('%Y-%m')
    
    orders = conn.execute(
        "SELECT id FROM orders WHERE strftime('%Y-%m', created_at) = ?", (month,)
    ).fetchall()
    
    order_ids = [o['id'] for o in orders]
    total_income = 0
    if order_ids:
        placeholders = ','.join('?' * len(order_ids))
        rows = conn.execute(
            f'SELECT unit_price, quantity FROM order_items WHERE order_id IN ({placeholders})',
            order_ids
        ).fetchall()
        total_income = sum(r['unit_price'] * r['quantity'] for r in rows)
    
    paid_count = conn.execute(
        "SELECT COUNT(*) as c FROM orders WHERE payment_status='paid' AND strftime('%Y-%m', created_at) = ?",
        (month,)
    ).fetchone()['c']
    
    pending_count = conn.execute(
        "SELECT COUNT(*) as c FROM orders WHERE payment_status='pending' AND strftime('%Y-%m', created_at) = ?",
        (month,)
    ).fetchone()['c']

    total_orders = conn.execute("SELECT COUNT(*) as c FROM orders").fetchone()['c']

    conn.close()
    return jsonify({
        'monthly_income': total_income,
        'monthly_orders': len(order_ids),
        'paid_count': paid_count,
        'pending_count': pending_count,
        'total_orders': total_orders
    })

# ─── ORDERS ──────────────────────────────────────────────────────────────────

@app.route('/api/orders', methods=['GET'])
def get_orders():
    conn = get_db()
    orders_rows = conn.execute('SELECT id FROM orders ORDER BY created_at DESC').fetchall()
    orders = [get_order_full(conn, row['id']) for row in orders_rows]
    conn.close()
    return jsonify(orders)

@app.route('/api/orders/<int:order_id>', methods=['GET'])
def get_order(order_id):
    conn = get_db()
    order = get_order_full(conn, order_id)
    conn.close()
    if not order:
        return jsonify({'error': 'Not found'}), 404
    return jsonify(order)

@app.route('/api/orders', methods=['POST'])
def create_order():
    data = request.get_json()
    if not data or not data.get('customer_name'):
        return jsonify({'error': 'customer_name required'}), 400

    conn = get_db()
    cur = conn.execute(
        "INSERT INTO orders (customer_name, payment_status, notes) VALUES (?, ?, ?)",
        (data['customer_name'], data.get('payment_status', 'pending'), data.get('notes', ''))
    )
    order_id = cur.lastrowid

    for item in data.get('items', []):
        conn.execute(
            "INSERT INTO order_items (order_id, product_name, quantity, size, unit_price) VALUES (?,?,?,?,?)",
            (order_id, item.get('product_name',''), int(item.get('quantity', 1)),
             item.get('size',''), int(item.get('unit_price', 0)))
        )

    conn.commit()
    order = get_order_full(conn, order_id)
    conn.close()
    return jsonify(order), 201

@app.route('/api/orders/<int:order_id>', methods=['PUT'])
def update_order(order_id):
    data = request.get_json()
    conn = get_db()
    
    existing = conn.execute('SELECT id FROM orders WHERE id = ?', (order_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({'error': 'Not found'}), 404

    conn.execute(
        "UPDATE orders SET customer_name=?, payment_status=?, notes=?, updated_at=datetime('now') WHERE id=?",
        (data.get('customer_name'), data.get('payment_status', 'pending'),
         data.get('notes', ''), order_id)
    )

    # Replace items
    conn.execute('DELETE FROM order_items WHERE order_id = ?', (order_id,))
    for item in data.get('items', []):
        conn.execute(
            "INSERT INTO order_items (order_id, product_name, quantity, size, unit_price) VALUES (?,?,?,?,?)",
            (order_id, item.get('product_name',''), int(item.get('quantity',1)),
             item.get('size',''), int(item.get('unit_price',0)))
        )

    conn.commit()
    order = get_order_full(conn, order_id)
    conn.close()
    return jsonify(order)

@app.route('/api/orders/<int:order_id>', methods=['DELETE'])
def delete_order(order_id):
    conn = get_db()
    # Delete images from disk first
    images = conn.execute('SELECT filename FROM order_images WHERE order_id = ?', (order_id,)).fetchall()
    for img in images:
        path = os.path.join(UPLOAD_FOLDER, img['filename'])
        if os.path.exists(path):
            os.remove(path)
    
    conn.execute('DELETE FROM orders WHERE id = ?', (order_id,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

# ─── IMAGE UPLOAD ─────────────────────────────────────────────────────────────

@app.route('/api/orders/<int:order_id>/images', methods=['POST'])
def upload_images(order_id):
    conn = get_db()
    existing = conn.execute('SELECT id FROM orders WHERE id = ?', (order_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({'error': 'Order not found'}), 404

    uploaded = []
    files = request.files.getlist('images')
    
    for file in files:
        if file and allowed_file(file.filename):
            ext = file.filename.rsplit('.', 1)[1].lower()
            unique_name = f"{uuid.uuid4().hex}.{ext}"
            file.save(os.path.join(UPLOAD_FOLDER, unique_name))
            conn.execute(
                "INSERT INTO order_images (order_id, filename, original_name) VALUES (?,?,?)",
                (order_id, unique_name, secure_filename(file.filename))
            )
            uploaded.append({'filename': unique_name, 'url': f'/uploads/{unique_name}',
                             'original_name': file.filename})

    conn.commit()
    conn.close()
    return jsonify({'uploaded': uploaded}), 201

@app.route('/api/images/<int:image_id>', methods=['DELETE'])
def delete_image(image_id):
    conn = get_db()
    img = conn.execute('SELECT * FROM order_images WHERE id = ?', (image_id,)).fetchone()
    if img:
        path = os.path.join(UPLOAD_FOLDER, img['filename'])
        if os.path.exists(path):
            os.remove(path)
        conn.execute('DELETE FROM order_images WHERE id = ?', (image_id,))
        conn.commit()
    conn.close()
    return jsonify({'success': True})

# ─── CSV IMPORT ──────────────────────────────────────────────────────────────

@app.route('/api/orders/import-csv', methods=['POST'])
def import_csv():
    import csv
    import io

    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400

    file = request.files['file']
    if not file.filename.endswith('.csv'):
        return jsonify({'error': 'File must be a .csv'}), 400

    try:
        content = file.read().decode('utf-8-sig')  # handles BOM
        reader = csv.DictReader(io.StringIO(content))
        
        # Normalize headers (strip spaces, lowercase)
        fieldnames = [f.strip().lower() for f in (reader.fieldnames or [])]
        
        imported = []
        errors = []
        
        conn = get_db()
        for i, row in enumerate(reader, start=2):  # start=2 because row 1 is header
            # Normalize keys
            row = {k.strip().lower(): (v.strip() if v else '') for k, v in row.items()}
            
            customer_name = row.get('customer_name') or row.get('اسم العميل') or row.get('customer') or ''
            if not customer_name:
                errors.append(f'Row {i}: missing customer_name')
                continue
            
            payment_status = row.get('payment_status') or row.get('حالة الدفع') or 'pending'
            if payment_status not in ('paid', 'pending'):
                payment_status = 'pending'
            
            notes = row.get('notes') or row.get('ملاحظات') or ''
            
            cur = conn.execute(
                "INSERT INTO orders (customer_name, payment_status, notes) VALUES (?, ?, ?)",
                (customer_name, payment_status, notes)
            )
            order_id = cur.lastrowid
            
            # Support single item columns in CSV
            product_name = row.get('product_name') or row.get('المنتج') or ''
            if product_name:
                try:
                    quantity = int(row.get('quantity') or row.get('الكمية') or 1)
                except ValueError:
                    quantity = 1
                try:
                    unit_price = int(row.get('unit_price') or row.get('السعر') or 0)
                except ValueError:
                    unit_price = 0
                size = row.get('size') or row.get('المقاس') or ''
                
                conn.execute(
                    "INSERT INTO order_items (order_id, product_name, quantity, size, unit_price) VALUES (?,?,?,?,?)",
                    (order_id, product_name, quantity, size, unit_price)
                )
            
            imported.append(get_order_full(conn, order_id))
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'imported_count': len(imported),
            'errors': errors,
            'orders': imported
        }), 201

    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/orders/csv-template', methods=['GET'])
def csv_template():
    import io
    output = io.StringIO()
    output.write('customer_name,payment_status,notes,product_name,quantity,size,unit_price\n')
    output.write('أحمد محمد,pending,توصيل سريع,فستان بنات,2,4 سنوات,150\n')
    output.write('سارة علي,paid,,تيشيرت ولاد,1,6 سنوات,80\n')
    
    from flask import Response
    return Response(
        '\ufeff' + output.getvalue(),  # BOM for Excel Arabic support
        mimetype='text/csv',
        headers={'Content-Disposition': 'attachment; filename=orders_template.csv'}
    )


# ─── RUN ─────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    print("🚀 Kids Order System running on http://localhost:5000")
    app.run(debug=True, port=5000)
