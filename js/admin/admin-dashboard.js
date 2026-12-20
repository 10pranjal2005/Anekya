
import { auth, db } from "../firebase-config.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    doc,
    getDoc,
    collection,
    getCountFromServer
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const adminEmail = document.getElementById("adminEmail");
const logoutButton = document.getElementById("logoutButton");
const dashboardMessage = document.getElementById("dashboardMessage");

async function loadCount(collectionName, elementId) {
    try {
        const result = await getCountFromServer(
            collection(db, collectionName)
        );

        document.getElementById(elementId).textContent =
            result.data().count;
    } catch (error) {
        console.error(`Could not load ${collectionName}:`, error);
        document.getElementById(elementId).textContent = "—";
    }
}

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.replace("login.html");
        return;
    }

    try {
        if (!user.emailVerified) {
            await signOut(auth);
            window.location.replace("login.html");
            return;
        }

        const adminRef = doc(db, "admin_users", user.uid);
        const adminSnapshot = await getDoc(adminRef);

        if (!adminSnapshot.exists()) {
            await signOut(auth);
            window.location.replace("login.html");
            return;
        }

        const adminData = adminSnapshot.data();

        if (
            adminData.active !== true ||
            adminData.email !== user.email ||
            adminData.role !== "admin"
        ) {
            await signOut(auth);
            window.location.replace("login.html");
            return;
        }

        adminEmail.textContent = user.email;

        await Promise.all([
            loadCount("products", "productCount"),
            loadCount("categories", "categoryCount"),
            loadCount("orders", "orderCount"),
            loadCount("users", "customerCount")
        ]);

    } catch (error) {
        console.error("Dashboard authorization error:", error);
        dashboardMessage.textContent =
            "Unable to verify administrator access. Please refresh.";
    }
});

logoutButton?.addEventListener("click", async () => {
    try {
        await signOut(auth);
        window.location.replace("login.html");
    } catch (error) {
        dashboardMessage.textContent = "Unable to sign out. Try again.";
        console.error(error);
    }
});

// Management modules will be connected in the next development phase.
document.querySelectorAll("[data-module]").forEach((link) => {
    link.addEventListener("click", (event) => {
        event.preventDefault();

        dashboardMessage.textContent =
            `${link.dataset.module} management will be connected next.`;
    });
});
