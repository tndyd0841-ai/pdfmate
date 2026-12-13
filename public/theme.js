// 첫 화면 깜빡임 방지용: 저장된 테마(또는 시스템 설정)를 먼저 적용
try { var t = localStorage.getItem('theme'); if (t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark'); } catch (e) {}
