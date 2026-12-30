document.addEventListener('click', (e) => {
    if (e.target.closest('.mobile-nav-link')) document.querySelector('#menu-toggle').checked = false;
});
