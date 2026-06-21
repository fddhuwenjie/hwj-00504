#!/bin/bash
cd "$(dirname "$0")"

echo "=============================================="
echo "  🎓 校园社团活动报名平台启动脚本"
echo "=============================================="

DB_FILE="backend/data/campus_club.db"
if [ ! -f "$DB_FILE" ]; then
  echo "📦 首次启动，正在初始化数据库..."
  cd backend
  node data/initDB.js
  cd ..
  echo "✅ 数据库初始化完成"
fi

echo ""
echo "🚀 启动后端服务 (端口: 8504)..."
cd backend
node server.js &
BACKEND_PID=$!
cd ..

sleep 2

echo "🚀 启动前端服务 (端口: 3504)..."
cd frontend
python3 -m http.server 3504 &
FRONTEND_PID=$!
cd ..

sleep 1

echo ""
echo "=============================================="
echo "  ✅ 服务启动完成！"
echo "=============================================="
echo "  🌐 前端地址: http://localhost:3504"
echo "  🔧 后端地址: http://localhost:8504"
echo "  📖 API健康检查: http://localhost:8504/api/health"
echo ""
echo "  👤 管理员登录: admin / admin123"
echo "  🎓 学生学号: 2024000001 ~ 2024000030"
echo ""
echo "  按 Ctrl+C 停止所有服务"
echo "=============================================="

trap "echo ''; echo '🛑 正在停止服务...'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; echo '✅ 服务已停止'; exit 0" INT

wait
