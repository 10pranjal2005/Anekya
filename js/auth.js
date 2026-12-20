
/* ==========================================
   ANEKYA - AUTHENTICATION SERVICE
========================================== */

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    sendPasswordResetEmail,
    setPersistence,
    browserLocalPersistence,
    updateProfile
} from
"https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import { auth } from "./firebase-config.js";


// SET AUTHENTICATION PERSISTENCE

export async function initializeAuthPersistence() {

    await setPersistence(
        auth,
        browserLocalPersistence
    );

}


// REGISTER CUSTOMER

export async function registerUser(name, email, password) {

    try {

        const credentials =
            await createUserWithEmailAndPassword(
                auth,
                email.trim(),
                password
            );

        await updateProfile(credentials.user, {
            displayName: name.trim()
        });

        return credentials.user;

    } catch (error) {

        console.error("Registration error:", error);

        throw error;

    }

}


// CUSTOMER LOGIN

export async function loginUser(email, password) {

    try {

        const credentials =
            await signInWithEmailAndPassword(
                auth,
                email.trim(),
                password
            );

        return credentials.user;

    } catch (error) {

        console.error("Login error:", error);

        throw error;

    }

}


// CUSTOMER LOGOUT

export async function logoutUser() {

    try {

        await signOut(auth);

    } catch (error) {

        console.error("Logout error:", error);

        throw error;

    }

}


// PASSWORD RESET

export async function resetPassword(email) {

    try {

        await sendPasswordResetEmail(
            auth,
            email.trim()
        );

    } catch (error) {

        console.error("Password reset error:", error);

        throw error;

    }

}


// AUTHENTICATION STATE LISTENER

export function observeAuthState(callback) {

    return onAuthStateChanged(
        auth,
        callback
    );

}


// GET CURRENT USER

export function getCurrentUser() {

    return auth.currentUser;

}

window.getAnekyaCurrentUser = getCurrentUser;