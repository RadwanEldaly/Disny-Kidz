# 👗 نظام إدارة طلبات ملابس الأطفال
# Kids Fashion Order Management System

## 🚀 تشغيل السيستم / How to Run

### المتطلبات / Requirements
- Python 3.8+
- pip

### خطوات التشغيل / Steps

```bash
# 1. تثبيت المكتبات / Install dependencies
pip install flask flask-cors

# 2. تشغيل السيستم / Start the system
python app.py

# 3. افتح المتصفح / Open browser
http://localhost:5000
```

---

## 🗂️ هيكل المشروع / Project Structure

```
kids-order-system/
├── app.py              ← Backend (Flask + SQLite)
├── orders.db           ← Database (auto-created)
├── uploads/            ← Product images
└── public/
    ├── index.html      ← Frontend SPA
    ├── css/style.css   ← Styles
    └── js/app.js       ← Frontend Logic
```

---

## ✅ المميزات / Features

| الميزة | Feature |
|--------|---------|
| داشبورد دخل الشهر | Monthly Income Dashboard |
| كروت العملاء والطلبات | Customer & Order Cards |
| إضافة وتعديل الطلبات | Add & Edit Orders |
| رفع صور المنتجات | Product Image Upload |
| حالة الدفع (مدفوع / معلق) | Payment Status (Paid / Pending) |
| دعم عربي وإنجليزي | Arabic & English Support |
| فلترة الطلبات | Order Filtering |
| حذف الطلبات والصور | Delete Orders & Images |

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/orders` | جميع الطلبات |
| POST | `/api/orders` | إضافة طلب |
| PUT | `/api/orders/:id` | تعديل طلب |
| DELETE | `/api/orders/:id` | حذف طلب |
| GET | `/api/stats/monthly` | إحصائيات الشهر |
| POST | `/api/orders/:id/images` | رفع صور |
| DELETE | `/api/images/:id` | حذف صورة |

---

## 🎨 الألوان / Colors
- Primary: `#380369`
- White: `#ffffff`

Built with Flask + SQLite + Vanilla JS
