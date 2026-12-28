
import { observeAuthState } from "./auth.js";
import { db } from "./firebase-config.js";

import {
    doc,
    getDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

/* ==========================================
   ANEKYA CUSTOMER PAGE AUTHENTICATION GUARD
========================================== */

// Every page that loads this guard is protected.
// login.html must NOT load this script.

const currentPage = window.location.pathname
    .split("/")
    .pop()
    .toLowerCase() || "index.html";

let redirecting = false;

/* ==========================================
   REDIRECT TO LOGIN
========================================== */

function redirectToLogin() {

    if (redirecting) return;

    redirecting = true;

    const loginURL =
        `login.html?redirect=${encodeURIComponent(currentPage)}`;

    window.location.replace(loginURL);
}

/* ==========================================
   VERIFY CUSTOMER PROFILE
========================================== */

async function verifyCustomer(user) {

    try {

        const profileReference = doc(
            db,
            "users",
            user.uid
        );

        const profileSnapshot = await getDoc(profileReference);

        if (
            !profileSnapshot.exists() ||
            profileSnapshot.data().profileCompleted !== true
        ) {

            redirectToLogin();

            return;

        }

        console.log(
            `ANEKYA access verified: ${currentPage}`
        );

    } catch (error) {

        console.error(
            "Customer access verification failed:",
            error
        );

        // Fail closed if account verification fails.
        redirectToLogin();

    }

}

/* ==========================================
   AUTHENTICATION STATE
========================================== */

observeAuthState(async user => {

    if (!user) {

        redirectToLogin();

        return;

    }

    await verifyCustomer(user);

});

