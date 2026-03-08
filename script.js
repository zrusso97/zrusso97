// ============================================
// Alexander's Family Restaurant — Scripts
// ============================================

document.addEventListener('DOMContentLoaded', () => {

  // ---------- MOBILE NAV TOGGLE ----------
  const mobileToggle = document.getElementById('mobileToggle');
  const mainNav = document.getElementById('mainNav');

  if (mobileToggle && mainNav) {
    mobileToggle.addEventListener('click', () => {
      mainNav.classList.toggle('open');
      mobileToggle.classList.toggle('active');
    });

    // Close nav when a link is clicked
    mainNav.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        mainNav.classList.remove('open');
        mobileToggle.classList.remove('active');
      });
    });
  }

  // ---------- HEADER SCROLL EFFECT ----------
  const header = document.getElementById('header');
  if (header) {
    window.addEventListener('scroll', () => {
      header.classList.toggle('scrolled', window.scrollY > 50);
    }, { passive: true });
  }

  // ---------- SMOOTH SCROLL FOR ANCHOR LINKS ----------
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
      const target = document.querySelector(anchor.getAttribute('href'));
      if (target) {
        e.preventDefault();
        const headerHeight = header ? header.offsetHeight : 0;
        const top = target.getBoundingClientRect().top + window.scrollY - headerHeight;
        window.scrollTo({ top, behavior: 'smooth' });
      }
    });
  });

  // ---------- MENU FILTER TABS ----------
  const menuTabs = document.querySelectorAll('.menu-tab');
  const menuItems = document.querySelectorAll('.menu-item');
  const menuHeaders = document.querySelectorAll('.menu-category-header');

  menuTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const category = tab.dataset.category;

      // Update active tab
      menuTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      // Filter items
      if (category === 'all') {
        menuItems.forEach(item => item.classList.remove('hidden'));
        menuHeaders.forEach(header => header.classList.remove('hidden'));
      } else {
        menuItems.forEach(item => {
          item.classList.toggle('hidden', item.dataset.category !== category);
        });
        menuHeaders.forEach(header => {
          header.classList.toggle('hidden', header.dataset.category !== category);
        });
      }
    });
  });

  // ---------- TODAY'S HOURS ----------
  const todayHoursEl = document.getElementById('todayHours');
  if (todayHoursEl) {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const hours = {
      0: '11:00 AM – 8:00 PM',   // Sunday
      1: 'Closed',                 // Monday
      2: '11:00 AM – 8:00 PM',   // Tuesday
      3: '11:00 AM – 8:00 PM',   // Wednesday
      4: '11:00 AM – 8:00 PM',   // Thursday
      5: '11:00 AM – 9:00 PM',   // Friday
      6: '11:00 AM – 9:00 PM',   // Saturday
    };
    const today = new Date().getDay();
    todayHoursEl.textContent = hours[today];

    // Highlight today's row in the hours table
    const hoursRows = document.querySelectorAll('.hours-table tr');
    // The table rows are ordered Mon(0) through Sun(6)
    // Map JS day (0=Sun..6=Sat) to table row index (0=Mon..6=Sun)
    const rowMap = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 0: 6 };
    const todayRow = hoursRows[rowMap[today]];
    if (todayRow) {
      todayRow.style.background = 'rgba(123, 45, 59, 0.06)';
      todayRow.style.fontWeight = '600';
    }
  }

  // ---------- PDF DOWNLOAD PLACEHOLDER ----------
  const downloadBtn = document.getElementById('downloadMenu');
  if (downloadBtn) {
    downloadBtn.addEventListener('click', (e) => {
      e.preventDefault();
      alert('PDF menu download will be available soon! In the meantime, please call us at (570) 876-9993 for our full menu.');
    });
  }

});
