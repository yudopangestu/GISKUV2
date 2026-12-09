// Adds a toolbar button on the map that opens the HGU dashboard.
(function () {
    var container = document.getElementById('top-left-container');
    if (!container) return;
    var control = document.createElement('div');
    control.className = 'ol-unselectable ol-control dashboard-link-control';
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'dashboard-link-button';
    button.title = 'Dashboard HGU';
    button.setAttribute('aria-label', 'Buka Dashboard HGU');
    button.addEventListener('click', function () { window.location.href = 'dashboard.html'; });
    control.appendChild(button);
    container.appendChild(control);
})();
