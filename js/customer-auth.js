
/* =====================================================
   ANEKYA - CUSTOMER AUTHENTICATION CONTROLLER
===================================================== */

import {
    initializeAuthPersistence,
    registerUser,
    loginUser,
    resetPassword,
    observeAuthState,
    getCurrentUser
} from "./auth.js";

import { db } from "./firebase-config.js";

import {
    doc,
    getDoc,
    setDoc,
    updateDoc,
    collection,
    addDoc,
    serverTimestamp,
    runTransaction,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


/* ==========================================
   DOM ELEMENTS
========================================== */

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const profileSetupForm = document.getElementById("profileSetupForm");

const loginTab = document.getElementById("loginTab");
const registerTab = document.getElementById("registerTab");

const authHeading = document.getElementById("authHeading");
const authSubheading = document.getElementById("authSubheading");
const authBottomNote = document.getElementById("authBottomNote");

const authMessage = document.getElementById("authMessage");

const forgotPasswordButton =
    document.getElementById("forgotPasswordButton");

const loginSubmitButton =
    document.getElementById("loginSubmitButton");

const registerSubmitButton =
    document.getElementById("registerSubmitButton");

const profileSubmitButton =
    document.getElementById("profileSubmitButton");


/* ==========================================
   APPLICATION STATE
========================================== */

let authFlowBusy = false;
let authInitialized = false;

/* ==========================================
   REGISTERED CUSTOMER COUNTER
========================================== */

async function recordRegisteredCustomer(uid) {

    const statsRef = doc(
        db,
        "customer_stats",
        "public"
    );

    const claimRef = doc(
        db,
        "customer_counter_claims",
        uid
    );

    await runTransaction(db, async transaction => {

        const statsSnapshot = await transaction.get(statsRef);
        const claimSnapshot = await transaction.get(claimRef);

        if (!statsSnapshot.exists()) {
            throw new Error("Customer counter is not initialized.");
        }

        // Prevent duplicate counting for the same account.
        if (claimSnapshot.exists()) {
            return;
        }

        const currentCount =
            statsSnapshot.data().totalRegisteredCustomers;

        transaction.update(statsRef, {
            totalRegisteredCustomers: currentCount + 1,
            updatedAt: serverTimestamp()
        });

        transaction.set(claimRef, {
            uid: uid,
            createdAt: serverTimestamp()
        });

    });

}

/* ==========================================
   LIVE CUSTOMER COUNTER
========================================== */

const customerCountElement =
    document.getElementById("customerCount");

if (customerCountElement) {

    const statsRef = doc(
        db,
        "customer_stats",
        "public"
    );

    onSnapshot(statsRef, snapshot => {

        if (!snapshot.exists()) {
            customerCountElement.textContent = "—";
            return;
        }

        const count =
            snapshot.data().totalRegisteredCustomers;

        customerCountElement.textContent =
            Number(count).toLocaleString("en-IN");

    }, error => {

        console.error("Customer counter error:", error);

        customerCountElement.textContent = "—";

    });

}


/* ==========================================
   MESSAGE HANDLING
========================================== */

function showMessage(message, type = "success") {

    authMessage.textContent = message;

    authMessage.className = `auth-message ${type}`;

    authMessage.hidden = false;

}


function clearMessage() {

    authMessage.textContent = "";

    authMessage.className = "auth-message";

    authMessage.hidden = true;

}


/* ==========================================
   FORM UTILITIES
========================================== */

function setButtonLoading(button, loading, loadingText) {

    if (!button) return;

    if (loading) {

        button.dataset.originalText =
            button.textContent.trim();

        button.disabled = true;

        button.textContent = loadingText;

    } else {

        button.disabled = false;

        if (button.dataset.originalText) {
            button.textContent = button.dataset.originalText;
        }

    }

}


function getFirebaseErrorMessage(error) {

    const code = error?.code || "";

    const messages = {

        "auth/email-already-in-use":
            "An account with this email already exists. Please sign in.",

        "auth/invalid-email":
            "Please enter a valid email address.",

        "auth/weak-password":
            "Please choose a stronger password.",

        "auth/invalid-credential":
            "Incorrect email or password. Please try again.",

        "auth/user-not-found":
            "No account was found with this email address.",

        "auth/wrong-password":
            "Incorrect password. Please try again.",

        "auth/too-many-requests":
            "Too many attempts. Please wait a while and try again.",

        "auth/network-request-failed":
            "Network error. Please check your internet connection.",

        "auth/operation-not-allowed":
            "Email and password sign-in is not enabled in Firebase.",

        "auth/user-disabled":
            "This account has been disabled. Please contact support."

    };

    return messages[code] ||
        "Something went wrong. Please try again.";

}


/* ==========================================
   AUTH SCREEN SWITCHING
========================================== */

function showLoginScreen() {

    clearMessage();

    loginForm.hidden = false;
    registerForm.hidden = true;
    profileSetupForm.hidden = true;

    loginTab.hidden = false;
    registerTab.hidden = false;

    loginTab.classList.add("active");
    registerTab.classList.remove("active");

    loginTab.setAttribute("aria-selected", "true");
    registerTab.setAttribute("aria-selected", "false");

    authHeading.textContent = "Welcome Back";

    authSubheading.textContent =
        "Sign in to continue exploring our collection.";

    authBottomNote.textContent =
        "New to ANEKYA? Create an account to get started.";

    if (window.lucide) {
        window.lucide.createIcons();
    }

}


function showRegisterScreen() {

    clearMessage();

    loginForm.hidden = true;
    registerForm.hidden = false;
    profileSetupForm.hidden = true;

    loginTab.hidden = false;
    registerTab.hidden = false;

    loginTab.classList.remove("active");
    registerTab.classList.add("active");

    loginTab.setAttribute("aria-selected", "false");
    registerTab.setAttribute("aria-selected", "true");

    authHeading.textContent = "Create Your Account";

    authSubheading.textContent =
        "Join ANEKYA and discover jewellery made for every occasion.";

    authBottomNote.textContent =
        "Already have an account? Sign in to continue.";

    if (window.lucide) {
        window.lucide.createIcons();
    }

}


function showProfileSetupScreen(user) {

    clearMessage();

    loginForm.hidden = true;
    registerForm.hidden = true;
    profileSetupForm.hidden = false;

    loginTab.hidden = true;
    registerTab.hidden = true;

    authHeading.textContent = "Almost There";

    authSubheading.textContent =
        "Complete your delivery details to access the ANEKYA store.";

    authBottomNote.textContent =
        "Your information will be used to manage your orders and deliveries.";

    const nameInput = document.getElementById("profileName");

    if (nameInput && !nameInput.value) {
        nameInput.value = user.displayName || "";
    }

    if (window.lucide) {
        window.lucide.createIcons();
    }

}


/* ==========================================
   CUSTOMER PROFILE
========================================== */

async function getOrCreateCustomerProfile(user) {

    const profileReference = doc(
        db,
        "users",
        user.uid
    );

    const profileSnapshot = await getDoc(profileReference);

    if (profileSnapshot.exists()) {

        return profileSnapshot.data();

    }

    const newProfile = {

        name: user.displayName || "",

        email: user.email,

        phone: "",

        whatsapp: "",

        profileCompleted: false,

        createdAt: serverTimestamp(),

        updatedAt: serverTimestamp()

    };

    await setDoc(profileReference, newProfile);

    return {
        ...newProfile,
        profileCompleted: false
    };

}


/* ==========================================
   AUTHENTICATED CUSTOMER ROUTING
========================================== */

async function routeAuthenticatedCustomer(user) {

    if (!user) return;

    try {

        const profile = await getOrCreateCustomerProfile(user);

        if (profile.profileCompleted === true) {

            const requestedPage = new URLSearchParams(
    window.location.search
).get("redirect");

const allowedRedirects = [
    "contact.html",
    "about.html",
    "faqs.html"
];

const destination = allowedRedirects.includes(requestedPage)
    ? requestedPage
    : "index.html";

window.location.replace(destination);

            return;

        }

        showProfileSetupScreen(user);

    } catch (error) {

        console.error("Customer profile retrieval error:", error);

        showMessage(
            "We could not load your customer profile. Please refresh the page or try again.",
            "error"
        );

    }

}


/* ==========================================
   INITIALIZE AUTHENTICATION
========================================== */

async function initializeCustomerAuth() {

    try {

        await initializeAuthPersistence();

        authInitialized = true;

        observeAuthState(async user => {

            if (!authInitialized || authFlowBusy) return;

            if (user) {

                await routeAuthenticatedCustomer(user);

            }

        });

    } catch (error) {

        console.error("Authentication initialization error:", error);

        showMessage(
            "Authentication could not be initialized. Please refresh the page.",
            "error"
        );

    }

}


/* ==========================================
   LOGIN
========================================== */

loginForm.addEventListener("submit", async event => {

    event.preventDefault();

    clearMessage();

    if (!loginForm.reportValidity()) return;

    const email =
        document.getElementById("loginEmail").value.trim();

    const password =
        document.getElementById("loginPassword").value;

    authFlowBusy = true;

    setButtonLoading(
        loginSubmitButton,
        true,
        "Signing In..."
    );

    try {

        const user = await loginUser(email, password);

        await routeAuthenticatedCustomer(user);

    } catch (error) {

        console.error("Customer login error:", error);

        showMessage(
            getFirebaseErrorMessage(error),
            "error"
        );

    } finally {

        authFlowBusy = false;

        setButtonLoading(
            loginSubmitButton,
            false
        );

    }

});


/* ==========================================
   REGISTRATION
========================================== */

registerForm.addEventListener("submit", async event => {

    event.preventDefault();

    clearMessage();

    if (!registerForm.reportValidity()) return;

    const name =
        document.getElementById("registerName").value.trim();

    const email =
        document.getElementById("registerEmail").value.trim();

    const password =
        document.getElementById("registerPassword").value;

    const confirmPassword =
        document.getElementById("confirmPassword").value;

    if (name.length < 2) {

        showMessage(
            "Please enter your full name.",
            "error"
        );

        return;

    }

    if (password.length < 8) {

        showMessage(
            "Your password must contain at least 8 characters.",
            "error"
        );

        return;

    }

    if (password !== confirmPassword) {

        showMessage(
            "The passwords do not match.",
            "error"
        );

        return;

    }

    authFlowBusy = true;

    setButtonLoading(
        registerSubmitButton,
        true,
        "Creating Account..."
    );

    try {

        const user = await registerUser(
            name,
            email,
            password
        );

        const profileReference = doc(
            db,
            "users",
            user.uid
        );

        await setDoc(profileReference, {

            name: name,

            email: user.email,

            phone: "",

            whatsapp: "",

            profileCompleted: false,

            createdAt: serverTimestamp(),

            updatedAt: serverTimestamp()

        });

        try {

    await recordRegisteredCustomer(user.uid);

} catch (counterError) {

    console.error(
        "Customer counter update failed:",
        counterError
    );

}

        document.getElementById("profileName").value = name;

        showProfileSetupScreen(user);

        showMessage(
            "Your account has been created. Please complete your delivery details.",
            "success"
        );

    } catch (error) {

        console.error("Customer registration error:", error);

        showMessage(
            getFirebaseErrorMessage(error),
            "error"
        );

    } finally {

        authFlowBusy = false;

        setButtonLoading(
            registerSubmitButton,
            false
        );

    }

});


/* ==========================================
   PROFILE COMPLETION
========================================== */

profileSetupForm.addEventListener("submit", async event => {

    event.preventDefault();

    clearMessage();

    if (!profileSetupForm.reportValidity()) return;

    const user = getCurrentUser();

    if (!user) {

        showMessage(
            "Your session has expired. Please sign in again.",
            "error"
        );

        return;

    }

    const fullName =
        document.getElementById("profileName").value.trim();

    const phone =
        document.getElementById("profilePhone").value.trim();

    const whatsapp =
        document.getElementById("profileWhatsapp").value.trim();

    const addressLine1 =
        document.getElementById("addressLine1").value.trim();

    const addressLine2 =
        document.getElementById("addressLine2").value.trim();

    const city =
        document.getElementById("profileCity").value.trim();

    const state =
        document.getElementById("profileState").value.trim();

    const pincode =
        document.getElementById("profilePincode").value.trim();

    const googleMapsLink =
        document.getElementById("googleMapsLink").value.trim();


    // Basic contact validation

    const phoneDigits = phone.replace(/\D/g, "");
    const whatsappDigits = whatsapp.replace(/\D/g, "");

    if (phoneDigits.length < 10 || phoneDigits.length > 13) {

        showMessage(
            "Please enter a valid phone number.",
            "error"
        );

        return;

    }

    if (whatsappDigits.length < 10 || whatsappDigits.length > 13) {

        showMessage(
            "Please enter a valid WhatsApp number.",
            "error"
        );

        return;

    }


    // PIN code validation

    if (!/^\d{6}$/.test(pincode)) {

        showMessage(
            "Please enter a valid 6-digit PIN code.",
            "error"
        );

        return;

    }


    // Google Maps link validation

    let mapsURL;

    try {

        mapsURL = new URL(googleMapsLink);

    } catch {

        showMessage(
            "Please enter a valid Google Maps location link.",
            "error"
        );

        return;

    }

    const validMapsHost =
        mapsURL.hostname === "maps.app.goo.gl" ||
        mapsURL.hostname === "goo.gl" ||
        mapsURL.hostname === "www.google.com" ||
        mapsURL.hostname === "google.com" ||
        mapsURL.hostname === "maps.google.com";

    if (
        mapsURL.protocol !== "https:" ||
        !validMapsHost
    ) {

        showMessage(
            "Please provide a valid HTTPS Google Maps sharing link.",
            "error"
        );

        return;

    }


    authFlowBusy = true;

    setButtonLoading(
        profileSubmitButton,
        true,
        "Saving Your Details..."
    );

    try {

        const profileReference = doc(
            db,
            "users",
            user.uid
        );


        // Save the first delivery address.

        const addressReference = collection(
            db,
            "users",
            user.uid,
            "addresses"
        );

        await addDoc(addressReference, {

            fullName,

            phone,

            whatsapp,

            addressLine1,

            addressLine2,

            city,

            state,

            pincode,

            googleMapsLink,

            isDefault: true,

            createdAt: serverTimestamp(),

            updatedAt: serverTimestamp()

        });


        // Mark the customer profile complete only
        // after the address has been saved successfully.

        await updateDoc(profileReference, {

            name: fullName,

            phone,

            whatsapp,

            profileCompleted: true,

            updatedAt: serverTimestamp()

        });


        showMessage(
            "Your profile has been saved successfully. Welcome to ANEKYA!",
            "success"
        );

        window.location.replace("index.html");

    } catch (error) {

        console.error("Profile completion error:", error);

        showMessage(
            "We could not save your details. Please check your information and try again.",
            "error"
        );

    } finally {

        authFlowBusy = false;

        setButtonLoading(
            profileSubmitButton,
            false
        );

    }

});


/* ==========================================
   PASSWORD RESET
========================================== */

forgotPasswordButton.addEventListener("click", async () => {

    clearMessage();

    const email =
        document.getElementById("loginEmail").value.trim();

    if (!email) {

        showMessage(
            "Please enter your email address first.",
            "error"
        );

        document.getElementById("loginEmail").focus();

        return;

    }

    forgotPasswordButton.disabled = true;

    try {

        await resetPassword(email);

        showMessage(
            "Password reset instructions have been sent to your email.",
            "success"
        );

    } catch (error) {

        console.error("Password reset error:", error);

        showMessage(
            getFirebaseErrorMessage(error),
            "error"
        );

    } finally {

        forgotPasswordButton.disabled = false;

    }

});


/* ==========================================
   TAB EVENTS
========================================== */

loginTab.addEventListener("click", showLoginScreen);

registerTab.addEventListener("click", showRegisterScreen);


/* ==========================================
   PASSWORD VISIBILITY
========================================== */

document.querySelectorAll("[data-password-target]").forEach(button => {

    button.addEventListener("click", () => {

        const inputId = button.dataset.passwordTarget;

        const input = document.getElementById(inputId);

        if (!input) return;

        const showPassword = input.type === "password";

        input.type = showPassword ? "text" : "password";

        button.setAttribute(
            "aria-label",
            showPassword ? "Hide password" : "Show password"
        );

        button.innerHTML = showPassword
            ? '<i data-lucide="eye-off" aria-hidden="true"></i>'
            : '<i data-lucide="eye" aria-hidden="true"></i>';

        if (window.lucide) {
            window.lucide.createIcons();
        }

    });

});


/* ==========================================
   START APPLICATION
========================================== */

initializeCustomerAuth();

console.log("ANEKYA customer authentication loaded.");
