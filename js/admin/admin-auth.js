
import { auth, db } from "../firebase-config.js";

import {
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    doc,
    getDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


/* =========================================
   DOM ELEMENTS
========================================= */

const loginForm = document.getElementById("adminLoginForm");
const loginButton = document.getElementById("loginButton");
const loginMessage = document.getElementById("loginMessage");

const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");

const passwordToggle = document.getElementById("adminPasswordToggle");
const forgotPasswordButton = document.getElementById("forgotPasswordButton");


/* =========================================
   MESSAGE HANDLING
========================================= */

function showMessage(message, type = "error") {
    loginMessage.textContent = message;
    loginMessage.className = `auth-message ${type}`;
    loginMessage.hidden = false;
}

function clearMessage() {
    loginMessage.textContent = "";
    loginMessage.className = "auth-message";
    loginMessage.hidden = true;
}


/* =========================================
   ADMIN AUTHORIZATION
========================================= */

async function checkAdmin(user) {
    if (!user || !user.emailVerified) return false;

    const adminRef = doc(db, "admin_users", user.uid);
    const adminSnapshot = await getDoc(adminRef);

    if (!adminSnapshot.exists()) return false;

    const adminData = adminSnapshot.data();

    return (
        adminData.active === true &&
        adminData.email === user.email &&
        adminData.role === "admin"
    );
}


/* =========================================
   EXISTING SESSION CHECK
========================================= */

onAuthStateChanged(auth, async (user) => {
    if (!user) return;

    try {
        if (await checkAdmin(user)) {
            window.location.replace("dashboard.html");
        }
    } catch (error) {
        console.error("Admin authorization check failed:", error);
    }
});


/* =========================================
   PASSWORD VISIBILITY TOGGLE
========================================= */

passwordToggle?.addEventListener("click", () => {

    const isPasswordHidden = passwordInput.type === "password";

    passwordInput.type = isPasswordHidden ? "text" : "password";

    passwordToggle.setAttribute(
        "aria-label",
        isPasswordHidden ? "Hide password" : "Show password"
    );

    passwordToggle.setAttribute(
        "aria-pressed",
        String(isPasswordHidden)
    );

    passwordToggle.innerHTML = isPasswordHidden
        ? '<i data-lucide="eye-off" aria-hidden="true"></i>'
        : '<i data-lucide="eye" aria-hidden="true"></i>';

    if (window.lucide) {
        window.lucide.createIcons();
    }
});


/* =========================================
   FORGOT PASSWORD
========================================= */

forgotPasswordButton?.addEventListener("click", async () => {

    clearMessage();

    const email = emailInput.value.trim();

    if (!email) {
        showMessage(
            "Please enter your administrator email address first."
        );

        emailInput.focus();
        return;
    }

    if (!emailInput.checkValidity()) {
        showMessage("Please enter a valid email address.");
        emailInput.focus();
        return;
    }

    forgotPasswordButton.disabled = true;
    forgotPasswordButton.textContent = "Sending reset link...";

    try {

        await sendPasswordResetEmail(auth, email);

        showMessage(
            "If an account exists for this email, a password reset link has been sent. Please check your inbox.",
            "success"
        );

    } catch (error) {

        console.error("Admin password reset error:", error);

        const messages = {
            "auth/invalid-email":
                "Please enter a valid email address.",

            "auth/user-not-found":
                "No account was found with this email address.",

            "auth/too-many-requests":
                "Too many attempts. Please try again later.",

            "auth/network-request-failed":
                "Network error. Check your connection."
        };

        showMessage(
            messages[error.code] ||
            "Unable to send the password reset email. Please try again."
        );

    } finally {

        forgotPasswordButton.disabled = false;
        forgotPasswordButton.textContent = "Forgot Password?";

    }
});


/* =========================================
   ADMIN LOGIN
========================================= */

loginForm?.addEventListener("submit", async (event) => {

    event.preventDefault();

    clearMessage();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";

    try {

        const credential = await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

        const authorized = await checkAdmin(credential.user);

        if (!authorized) {

            await signOut(auth);

            throw new Error(
                "This account is not authorized to access the ANEKYA admin dashboard."
            );
        }

        window.location.replace("dashboard.html");

    } catch (error) {

        console.error(error);

        const messages = {
            "auth/invalid-credential":
                "Incorrect email or password.",

            "auth/too-many-requests":
                "Too many attempts. Please try again later.",

            "auth/network-request-failed":
                "Network error. Check your connection.",

            "auth/user-disabled":
                "This administrator account has been disabled.",

            "auth/invalid-email":
                "Please enter a valid email address."
        };

        showMessage(
            messages[error.code] || error.message
        );

    } finally {

        loginButton.disabled = false;
        loginButton.innerHTML =
            'Sign In to Dashboard <i data-lucide="arrow-right" aria-hidden="true"></i>';

        if (window.lucide) {
            window.lucide.createIcons();
        }

    }
});
