
/* =====================================================
   ANEKYA - COMMON APPLICATION FUNCTIONS
===================================================== */

// 1. CURRENT YEAR

document.addEventListener('DOMContentLoaded', () => {

    const yearElement = document.getElementById('currentYear');

    if (yearElement) {
        yearElement.textContent = new Date().getFullYear();
    }

});


// 2. MOBILE NAVIGATION

document.addEventListener('DOMContentLoaded', () => {

    const menuButton = document.getElementById('mobileMenuButton');
    const mobileNavigation = document.getElementById('mobileNavigation');

    if (!menuButton || !mobileNavigation) return;

    function setMenuState(isOpen) {

        mobileNavigation.hidden = !isOpen;
        mobileNavigation.classList.toggle('active', isOpen);

        menuButton.setAttribute('aria-expanded', String(isOpen));

        menuButton.setAttribute(
            'aria-label',
            isOpen ? 'Close navigation menu' : 'Open navigation menu'
        );

        menuButton.innerHTML = isOpen
            ? '<i data-lucide="x" aria-hidden="true"></i>'
            : '<i data-lucide="menu" aria-hidden="true"></i>';

        if (window.lucide) {
            window.lucide.createIcons();
        }

    }

    // Set the initial state.

    setMenuState(false);

    menuButton.addEventListener('click', () => {

        const isOpen =
            menuButton.getAttribute('aria-expanded') === 'true';

        setMenuState(!isOpen);

    });

    // Close menu when a navigation link is selected.

    mobileNavigation.querySelectorAll('a').forEach(link => {

        link.addEventListener('click', () => {
            setMenuState(false);
        });

    });

    // Close menu with Escape key.

    document.addEventListener('keydown', event => {

        if (event.key === 'Escape') {
            setMenuState(false);
        }

    });

});


// 3. TOAST NOTIFICATIONS

function showToast(message, type = 'success') {

    let container = document.querySelector('.toast-container');

    if (!container) {

        container = document.createElement('div');

        container.className = 'toast-container';

        container.setAttribute('aria-live', 'polite');

        document.body.appendChild(container);

    }

    const toast = document.createElement('div');

    toast.className = `toast ${type}`;

    toast.textContent = message;

    container.appendChild(toast);

    setTimeout(() => {

        toast.remove();

        if (container.children.length === 0) {
            container.remove();
        }

    }, 3500);

}


// 4. MODAL CONTROLS

function openModal(modalId) {

    const modal = document.getElementById(modalId);

    if (!modal) return;

    modal.classList.add('active');

    document.body.classList.add('no-scroll');

}

function closeModal(modalId) {

    const modal = document.getElementById(modalId);

    if (!modal) return;

    modal.classList.remove('active');

    document.body.classList.remove('no-scroll');

}


// 5. IMAGE FALLBACK

function handleImageError(imageElement) {

    if (!imageElement) return;

    imageElement.onerror = null;

    imageElement.src =
        'https://placehold.co/600x600/F9EBDD/641D25?text=ANEKYA';

}


// 6. CURRENCY FORMATTER

function formatCurrency(amount) {

    return new Intl.NumberFormat('en-IN', {

        style: 'currency',

        currency: 'INR',

        maximumFractionDigits: 2

    }).format(Number(amount) || 0);

}


// 7. PREVENT UNINTENDED FORM SUBMISSIONS

document.addEventListener('submit', event => {

    const form = event.target;

    if (form.matches('[data-placeholder-form]')) {

        event.preventDefault();

        showToast(
            'This feature will be available soon.',
            'success'
        );

    }

});


// 8. GLOBAL EXPORTS

window.showToast = showToast;

window.openModal = openModal;

window.closeModal = closeModal;

window.handleImageError = handleImageError;

window.formatCurrency = formatCurrency;


console.log('ANEKYA common utilities loaded successfully.');
