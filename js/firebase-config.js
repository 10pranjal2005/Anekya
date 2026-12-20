
/* ==========================================
   ANEKYA - FIREBASE CONFIGURATION
========================================== */

import { initializeApp } from
"https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import { getAuth } from
"https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore
} from
"https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


// FIREBASE CONFIGURATION

const firebaseConfig = {

    apiKey: "AIzaSyDECd_dnH4NvQJB49ScNqMYiCTQIAvSjvY",

    authDomain: "anekya-474d5.firebaseapp.com",

    projectId: "anekya-474d5",

    storageBucket: "anekya-474d5.firebasestorage.app",

    messagingSenderId: "940454179330",

    appId: "1:940454179330:web:d474e242a8123a1f092d1b",

    measurementId: "G-7N151G8L3F"

};


// INITIALIZE FIREBASE

const app = initializeApp(firebaseConfig);


// INITIALIZE AUTHENTICATION

export const auth = getAuth(app);


// INITIALIZE FIRESTORE

export const db = getFirestore(app);


// EXPORT FIREBASE APP

export default app;


console.log("ANEKYA Firebase initialized successfully.");
console.log("Firebase Project:", app.options.projectId);
