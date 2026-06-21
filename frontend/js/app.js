const API_BASE = 'http://localhost:8504/api';

const App = {
  currentUser: null,
  userRole: null,

  init() {
    const saved = localStorage.getItem('club_user');
    if (saved) {
      try {
        const u = JSON.parse(saved);
        this.currentUser = u;
        this.userRole = u.role;
      } catch (e) {}
    }
    this.renderHeader();
  },

  saveUser(user) {
    this.currentUser = user;
    this.userRole = user.role;
    localStorage.setItem('club_user', JSON.stringify(user));
    this.renderHeader();
  },

  logout() {
    localStorage.removeItem('club_user');
    this.currentUser = null;
    this.userRole = null;
    location.href = 'index.html';
  },

  renderHeader() {
    const header = document.getElementById('header');
    if (!header) return;
    const page = location.pathname.split('/').pop() || 'index.html';
    const navItems = [
      { href: 'index.html', label: '首页', icon: '🏠', pages: ['index.html'] },
      { href: 'clubs.html', label: '社团', icon: '🎯', pages: ['clubs.html', 'club-detail.html'] },
      { href: 'activities.html', label: '活动', icon: '📅', pages: ['activities.html', 'activity-detail.html'] },
      { href: 'profile.html', label: '个人中心', icon: '👤', pages: ['profile.html'], needLogin: true },
      { href: 'admin.html', label: '管理后台', icon: '📊', pages: ['admin.html'], needAdmin: true },
    ];
    const navHtml = navItems.filter(item => {
      if (item.needLogin && !this.currentUser) return false;
      if (item.needAdmin && this.userRole !== 'admin') return false;
      return true;
    }).map(item => {
      const active = item.pages.includes(page) ? 'active' : '';
      return `<a href="${item.href}" class="${active}">${item.icon} ${item.label}</a>`;
    }).join('');

    let userHtml = '';
    if (this.currentUser) {
      const name = this.currentUser.name || this.currentUser.username;
      const initial = name ? name.charAt(0) : 'U';
      const roleLabel = this.userRole === 'admin' ? '管理员' : `${this.currentUser.major || ''} ${this.currentUser.grade || ''}`;
      userHtml = `
        <div class="user-chip" style="cursor:pointer" onclick="location.href='${this.userRole === 'admin' ? 'admin.html' : 'profile.html'}'">
          <span class="avatar">${initial}</span>
          <div>
            <div style="font-weight:600">${name}</div>
            <div style="font-size:11px;opacity:.85">${roleLabel}</div>
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="App.logout()" style="background:rgba(255,255,255,.15);color:#fff;border-color:rgba(255,255,255,.3)">退出</button>
      `;
    } else {
      userHtml = `<button class="btn btn-secondary btn-sm" onclick="App.showLogin()" style="background:rgba(255,255,255,.95);color:var(--primary);">登录</button>`;
    }

    header.innerHTML = `
      <div class="header-inner">
        <div style="display:flex;align-items:center;">
          <div class="logo">🎓 校园社团平台</div>
          <nav class="nav">${navHtml}</nav>
        </div>
        <div class="user-area">${userHtml}</div>
      </div>
    `;
  },

  showLogin() {
    UI.modal(`
      <h3>欢迎登录</h3>
      <div class="tabs" id="loginTabs">
        <div class="tab active" data-role="student">学生登录</div>
        <div class="tab" data-role="admin">管理员登录</div>
      </div>
      <div id="studentLoginForm">
        <div class="form-group">
          <label>学号</label>
          <input type="text" id="loginStudentNo" placeholder="如：2024000001 (提示：预置30个学生，学号为2024000001~2024000030)">
        </div>
        <div class="form-group">
          <label>手机号（可选）</label>
          <input type="text" id="loginPhone" placeholder="可不填">
        </div>
        <button class="btn btn-primary" style="width:100%" onclick="App.doLogin('student')">登录</button>
      </div>
      <div id="adminLoginForm" style="display:none">
        <div class="form-group">
          <label>用户名</label>
          <input type="text" id="loginAdminUser" value="admin">
        </div>
        <div class="form-group">
          <label>密码</label>
          <input type="password" id="loginAdminPwd" value="admin123">
        </div>
        <button class="btn btn-primary" style="width:100%" onclick="App.doLogin('admin')">登录</button>
      </div>
      <div style="margin-top:14px;padding:10px;background:#f9fafb;border-radius:6px;font-size:12px;color:var(--text-muted)">
        💡 演示提示：学生学号范围 2024000001 ~ 2024000030；管理员 admin / admin123
      </div>
    `, 440);

    document.querySelectorAll('#loginTabs .tab').forEach(tab => {
      tab.onclick = () => {
        document.querySelectorAll('#loginTabs .tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const role = tab.dataset.role;
        document.getElementById('studentLoginForm').style.display = role === 'student' ? 'block' : 'none';
        document.getElementById('adminLoginForm').style.display = role === 'admin' ? 'block' : 'none';
      };
    });
  },

  async doLogin(role) {
    try {
      let resp;
      if (role === 'student') {
        const studentNo = document.getElementById('loginStudentNo').value.trim();
        const phone = document.getElementById('loginPhone').value.trim();
        if (!studentNo) return UI.toast('请输入学号', 'error');
        resp = await API.post('/auth/student/login', { student_no: studentNo, phone });
      } else {
        const username = document.getElementById('loginAdminUser').value.trim();
        const password = document.getElementById('loginAdminPwd').value;
        resp = await API.post('/auth/admin/login', { username, password });
      }
      if (resp.success) {
        App.saveUser(resp.user);
        UI.closeModal();
        UI.toast('登录成功！', 'success');
        setTimeout(() => location.reload(), 600);
      }
    } catch (e) {
      UI.toast(e.message || '登录失败', 'error');
    }
  },

  requireStudent() {
    if (!this.currentUser || this.userRole !== 'student') {
      App.showLogin();
      return false;
    }
    return true;
  },

  requireAdmin() {
    if (!this.currentUser || this.userRole !== 'admin') {
      UI.modal(`
        <h3 style="margin-bottom:12px">🔒 需要管理员权限</h3>
        <p style="color:var(--text-muted);margin-bottom:20px">请使用管理员账号登录（admin / admin123）</p>
        <button class="btn btn-primary" style="width:100%" onclick="UI.closeModal();App.showLogin()">去登录</button>
      `, 400);
      return false;
    }
    return true;
  }
};

const API = {
  async get(url) {
    const res = await fetch(API_BASE + url);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '请求失败');
    return data;
  },
  async post(url, body) {
    const res = await fetch(API_BASE + url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '请求失败');
    return data;
  },
  async put(url, body) {
    const res = await fetch(API_BASE + url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '请求失败');
    return data;
  },
  async del(url) {
    const res = await fetch(API_BASE + url, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '请求失败');
    return data;
  }
};

const UI = {
  toast(msg, type = 'info', duration = 2500) {
    const div = document.createElement('div');
    div.className = `toast toast-${type}`;
    div.textContent = msg;
    document.body.appendChild(div);
    setTimeout(() => {
      div.style.transition = 'all .3s';
      div.style.opacity = '0';
      div.style.transform = 'translateX(120%)';
      setTimeout(() => div.remove(), 300);
    }, duration);
  },

  modal(content, width = 520) {
    let mask = document.getElementById('appModal');
    if (!mask) {
      mask = document.createElement('div');
      mask.id = 'appModal';
      mask.className = 'modal-mask';
      mask.innerHTML = `<div class="modal"><div class="modal-header"><h3 id="modalTitle"></h3><button class="modal-close" onclick="UI.closeModal()">&times;</button></div><div class="modal-body" id="modalBody"></div></div>`;
      document.body.appendChild(mask);
      mask.addEventListener('click', (e) => { if (e.target === mask) UI.closeModal(); });
    }
    mask.querySelector('.modal').style.maxWidth = width + 'px';
    const bodyEl = mask.querySelector('#modalBody');
    if (typeof content === 'string') {
      bodyEl.innerHTML = content;
    } else {
      bodyEl.innerHTML = '';
      bodyEl.appendChild(content);
    }
    mask.classList.add('show');
  },

  closeModal() {
    const mask = document.getElementById('appModal');
    if (mask) mask.classList.remove('show');
  },

  computeActivityDisplayStatus(activity) {
    if (!activity) return { status: 'published', text: '报名中' };
    if (activity.display_status) {
      const textMap = {
        'registration_open': '报名中',
        'registration_closed': '报名已截止',
        'ongoing': '进行中',
        'ended': '已结束',
        'cancelled': '已取消'
      };
      return { status: activity.display_status, text: activity.display_status_text || textMap[activity.display_status] || activity.display_status };
    }
    if (activity.status === 'cancelled') return { status: 'cancelled', text: '已取消' };
    const now = new Date();
    const deadline = new Date(activity.registration_deadline);
    const startTime = new Date(activity.start_time);
    const endTime = new Date(activity.end_time);
    if (now > endTime) return { status: 'ended', text: '已结束' };
    if (now >= startTime) return { status: 'ongoing', text: '进行中' };
    if (now > deadline) return { status: 'registration_closed', text: '报名已截止' };
    return { status: 'registration_open', text: '报名中' };
  },

  badgeStatus(status, type) {
    const map = {
      open: { cls: 'badge-open', txt: '招新中' },
      closed: { cls: 'badge-closed', txt: '已关闭' },
      published: { cls: 'badge-registration_open', txt: '报名中' },
      registration_open: { cls: 'badge-registration_open', txt: '报名中' },
      registration_closed: { cls: 'badge-registration_closed', txt: '报名已截止' },
      ongoing: { cls: 'badge-ongoing', txt: '进行中' },
      ended: { cls: 'badge-ended', txt: '已结束' },
      cancelled: { cls: 'badge-cancelled', txt: '已取消' },
      normal: { cls: 'badge-normal', txt: '正常' },
      late: { cls: 'badge-late', txt: '迟到' },
      absent: { cls: 'badge-absent', txt: '缺席' },
      registered: { cls: 'badge-registered', txt: '已报名' },
      waitlist: { cls: 'badge-waitlist', txt: '候补中' },
      'cancelled-reg': { cls: 'badge-cancelled-reg', txt: '已取消' },
      pending: { cls: 'badge-waitlist', txt: '待审核' },
      approved: { cls: 'badge-registered', txt: '已通过' },
      rejected: { cls: 'badge-rejected', txt: '已拒绝' },
    };
    let lookKey = status;
    if (type === 'reg' && status === 'cancelled') lookKey = 'cancelled-reg';
    const m = map[lookKey] || { cls: 'badge-ended', txt: status };
    return `<span class="badge ${m.cls}">${m.txt}</span>`;
  },

  activityBadge(activity) {
    const ds = this.computeActivityDisplayStatus(activity);
    return this.badgeStatus(ds.status);
  },

  ratingStars(score) {
    if (!score) return '<span style="color:var(--text-muted)">-</span>';
    const full = Math.round(score);
    let html = '';
    for (let i = 1; i <= 5; i++) {
      html += `<span class="star ${i <= full ? '' : 'empty'}">${i <= full ? '★' : '☆'}</span>`;
    }
    return `<span class="rating">${html}</span> <small style="color:var(--text-muted)">${score.toFixed(1)}</small>`;
  },

  formatDateTime(dt) {
    if (!dt) return '-';
    return dt.replace('T', ' ').slice(0, 16);
  },

  icon(emoji) { return `<span style="display:inline-block;width:18px;text-align:center">${emoji}</span>`; }
};

function chartBar(canvasId, labels, datasets, options = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight || 280;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const padding = { top: 30, right: 20, bottom: 50, left: 45 };
  const cw = w - padding.left - padding.right;
  const ch = h - padding.top - padding.bottom;
  if (!datasets || !datasets.length || !labels || !labels.length) {
    ctx.fillStyle = '#9ca3af';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂无数据', w / 2, h / 2);
    return;
  }
  const colors = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
  const maxVal = Math.max(...datasets.flatMap(d => d.data), 1) * 1.15;
  const groupWidth = cw / labels.length;
  const barWidth = (groupWidth * 0.7) / datasets.length;

  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding.top + ch / 4 * i;
    ctx.beginPath(); ctx.moveTo(padding.left, y); ctx.lineTo(padding.left + cw, y); ctx.stroke();
    ctx.fillStyle = '#6b7280'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(Math.round(maxVal - maxVal / 4 * i), padding.left - 6, y + 4);
  }

  labels.forEach((label, li) => {
    const groupX = padding.left + groupWidth * li + groupWidth * 0.15;
    datasets.forEach((ds, di) => {
      const val = ds.data[li] || 0;
      const bh = (val / maxVal) * ch;
      const x = groupX + barWidth * di;
      const y = padding.top + ch - bh;
      ctx.fillStyle = ds.color || colors[di % colors.length];
      ctx.fillRect(x, y, barWidth - 2, bh);
      if (val > 0) {
        ctx.fillStyle = '#1f2937'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(val, x + barWidth / 2 - 1, y - 4);
      }
    });
    ctx.fillStyle = '#6b7280'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
    const shortLabel = label.length > 8 ? label.slice(-5) : label;
    ctx.fillText(shortLabel, padding.left + groupWidth * (li + 0.5), h - padding.bottom + 18);
  });

  if (datasets.length > 1) {
    let legendX = padding.left;
    datasets.forEach((ds, di) => {
      ctx.fillStyle = ds.color || colors[di % colors.length];
      ctx.fillRect(legendX, 8, 12, 12);
      ctx.fillStyle = '#374151'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(ds.label || '', legendX + 16, 18);
      legendX += ctx.measureText(ds.label || '').width + 40;
    });
  }
}

function chartLine(canvasId, labels, datasets, options = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight || 280;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const padding = { top: 30, right: 20, bottom: 50, left: 45 };
  const cw = w - padding.left - padding.right;
  const ch = h - padding.top - padding.bottom;
  if (!datasets || !datasets.length || !labels || !labels.length) {
    ctx.fillStyle = '#9ca3af'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('暂无数据', w / 2, h / 2); return;
  }
  const colors = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];
  const allValues = datasets.flatMap(d => d.data);
  const maxVal = Math.max(...allValues, 1) * 1.15;
  const xStep = labels.length > 1 ? cw / (labels.length - 1) : cw;

  ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding.top + ch / 4 * i;
    ctx.beginPath(); ctx.moveTo(padding.left, y); ctx.lineTo(padding.left + cw, y); ctx.stroke();
    ctx.fillStyle = '#6b7280'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(Math.round(maxVal - maxVal / 4 * i), padding.left - 6, y + 4);
  }

  datasets.forEach((ds, di) => {
    const color = ds.color || colors[di % colors.length];
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
    ds.data.forEach((val, vi) => {
      const x = padding.left + xStep * vi;
      const y = padding.top + ch - (val / maxVal) * ch;
      if (vi === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = color;
    ds.data.forEach((val, vi) => {
      const x = padding.left + xStep * vi;
      const y = padding.top + ch - (val / maxVal) * ch;
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    });
  });

  labels.forEach((label, li) => {
    if (li % Math.ceil(labels.length / 7) !== 0 && li !== labels.length - 1) return;
    ctx.fillStyle = '#6b7280'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label.slice(5), padding.left + xStep * li, h - padding.bottom + 18);
  });

  if (datasets.length > 1) {
    let legendX = padding.left;
    datasets.forEach((ds, di) => {
      const color = ds.color || colors[di % colors.length];
      ctx.fillStyle = color;
      ctx.fillRect(legendX, 8, 12, 12);
      ctx.fillStyle = '#374151'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(ds.label || '', legendX + 16, 18);
      legendX += ctx.measureText(ds.label || '').width + 40;
    });
  }
}

function chartPie(canvasId, data, options = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight || 280;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const cx = w * 0.35, cy = h / 2, r = Math.min(w * 0.28, h * 0.38);
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const colors = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];
  let startAngle = -Math.PI / 2;
  data.forEach((d, i) => {
    const slice = (d.value / total) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, startAngle, startAngle + slice);
    ctx.closePath();
    ctx.fillStyle = d.color || colors[i % colors.length];
    ctx.fill();
    startAngle += slice;
  });
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1f2937'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('总计', cx, cy - 6);
  ctx.font = 'bold 20px sans-serif'; ctx.fillStyle = '#4f46e5';
  ctx.fillText(total, cx, cy + 18);

  let ly = 40;
  const lx = w * 0.7;
  data.forEach((d, i) => {
    const c = d.color || colors[i % colors.length];
    ctx.fillStyle = c; ctx.fillRect(lx, ly, 14, 14);
    ctx.fillStyle = '#374151'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left';
    const pct = ((d.value / total) * 100).toFixed(1);
    ctx.fillText(`${d.label}  ${d.value} (${pct}%)`, lx + 22, ly + 11);
    ly += 26;
  });
}

document.addEventListener('DOMContentLoaded', () => App.init());
