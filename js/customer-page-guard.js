import { observeAuthState } from "./auth.js";

/* ==========================================
   ANEKYA CUSTOMER PAGE AUTHENTICATION GUARD
========================================== */

const protectedPages = [
    "contact.html",
    "about.html",
    "faqs.html"
];

const currentPage = window.location.pathname
    .split("/")
    .pop()
    .toLowerCase();

if (protectedPages.includes(currentPage)) {
    observeAuthState((user) => {
        if (!user) {
            window.location.replace(
                `login.html?redirect=${encodeURIComponent(currentPage)}`
            );
        }
    });
}