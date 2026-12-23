
/* =====================================================
   ANEKYA - RETURN & REPLACEMENT
   Customer replacement requests
===================================================== */

import { auth, db } from "./firebase-config.js";
import { observeAuthState } from "./auth.js";

import {
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    where,
    onSnapshot,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


/* ==========================================
   CONSTANTS
========================================== */

const REPLACEMENT_WINDOW_MS = 32 * 60 * 60 * 1000;

const PLACEHOLDER_IMAGE =
    "https://placehold.co/200x200/F9EBDD/641D25?text=ANEKYA";


/* ==========================================
   DOM ELEMENTS
========================================== */

const loadingElement = document.getElementById("ordersLoading");
const errorElement = document.getElementById("ordersError");
const errorMessage = document.getElementById("ordersErrorMessage");
const emptyElement = document.getElementById("ordersEmpty");

const eligibleOrdersElement = document.getElementById("eligibleOrders");
const eligibleCountElement = document.getElementById("eligibleCount");

const requestsLoading = document.getElementById("requestsLoading");
const requestsEmpty = document.getElementById("requestsEmpty");
const requestsList = document.getElementById("requestsList");

const replacementModal = document.getElementById("replacementModal");
const modalPanel = replacementModal.querySelector(".rr-modal-panel");

const replacementForm = document.getElementById("replacementForm");
const replacementError = document.getElementById("replacementError");

const selectedOrderSummary =
    document.getElementById("selectedOrderSummary");

const submitButton = document.getElementById("submitReplacement");


/* ==========================================
   APPLICATION STATE
========================================== */

let currentUser = null;
let customerOrders = [];
let customerRequests = [];
let selectedOrder = null;

let unsubscribeOrders = null;
let unsubscribeRequests = null;

let previousFocus = null;
let requestInProgress = false;


/* ==========================================
   UTILITIES
========================================== */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}


function formatCurrency(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(Number(amount) || 0);
}


function getTimestamp(value) {
    if (!value) return 0;

    if (typeof value.toMillis === "function") {
        return value.toMillis();
    }

    if (value instanceof Date) {
        return value.getTime();
    }

    return 0;
}


function formatDate(value) {
    const milliseconds = getTimestamp(value);

    if (!milliseconds) return "Unavailable";

    return new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    }).format(new Date(milliseconds));
}


function showError(message) {
    loadingElement.hidden = true;
    errorElement.hidden = false;
    errorMessage.textContent = message;
}


function getExistingRequest(orderId) {
    return customerRequests.find(
        request => request.orderId === orderId
    );
}


function isReplacementEligible(order) {
    if (
        order.status !== "Order Delivered" ||
        !order.deliveredAt
    ) {
        return false;
    }

    if (getExistingRequest(order.id)) {
        return false;
    }

    const deliveredTime = getTimestamp(order.deliveredAt);
    const deadline = deliveredTime + REPLACEMENT_WINDOW_MS;
    const now = Date.now();

    return deliveredTime > 0 && now >= deliveredTime && now < deadline;
}


function getRemainingTime(order) {
    const deadline =
        getTimestamp(order.deliveredAt) + REPLACEMENT_WINDOW_MS;

    const remaining = Math.max(0, deadline - Date.now());

    const hours = Math.floor(remaining / (60 * 60 * 1000));
    const minutes = Math.floor(
        (remaining % (60 * 60 * 1000)) / (60 * 1000)
    );

    return `${hours}h ${minutes}m remaining`;
}


/* ==========================================
   CUSTOMER VERIFICATION
========================================== */

async function verifyCustomer(user) {
    const snapshot = await getDoc(doc(db, "users", user.uid));

    if (!snapshot.exists() || snapshot.data().profileCompleted !== true) {
        window.location.replace("login.html");
        return false;
    }

    return true;
}


/* ==========================================
   RENDER ELIGIBLE ORDERS
========================================== */

function renderEligibleOrders() {
    loadingElement.hidden = true;
    errorElement.hidden = true;

    const eligibleOrders = customerOrders.filter(
        isReplacementEligible
    );

    eligibleCountElement.textContent =
        `${eligibleOrders.length} Eligible`;

    emptyElement.hidden = eligibleOrders.length !== 0;

    eligibleOrdersElement.innerHTML = eligibleOrders.map(order => {
        const items = Array.isArray(order.items) ? order.items : [];

        const productsHTML = items.map(item => `
            <div class="rr-product">
                <img
                    src="${escapeHTML(item.imageUrl || PLACEHOLDER_IMAGE)}"
                    alt="${escapeHTML(item.name || "ANEKYA product")}"
                    onerror="this.onerror=null;this.src='${PLACEHOLDER_IMAGE}'"
                >
                <div>
                    <strong>${escapeHTML(item.name || "Product")}</strong>
                    <small>
                        Quantity: ${Number(item.quantity) || 0}
                        · ${formatCurrency(item.sellingPrice)}
                    </small>
                </div>
            </div>
        `).join("");

        return `
            <article class="rr-order-card">

                <div class="rr-order-top">
                    <div>
                        <strong>${escapeHTML(order.orderNumber || order.id)}</strong>
                        <small>Delivered: ${escapeHTML(formatDate(order.deliveredAt))}</small>
                    </div>

                    <div class="rr-deadline"
                         data-deadline-order="${escapeHTML(order.id)}">
                        ${getRemainingTime(order)}
                    </div>
                </div>

                <div class="rr-product-list">
                    ${productsHTML}
                </div>

                <div class="rr-order-bottom">
                    <strong>${formatCurrency(order.totalAmount)}</strong>

                    <button
                        type="button"
                        class="rr-replace-button"
                        data-replace-order="${escapeHTML(order.id)}">
                        Request Replacement
                    </button>
                </div>

            </article>
        `;
    }).join("");

    if (window.lucide) window.lucide.createIcons();
}


/* ==========================================
   UPDATE ELIGIBILITY COUNTDOWN
========================================== */

function refreshEligibility() {
    renderEligibleOrders();
}


/* ==========================================
   REQUEST HISTORY
========================================== */

function renderRequests() {
    requestsLoading.hidden = true;

    const sortedRequests = [...customerRequests].sort(
        (a, b) => getTimestamp(b.createdAt) - getTimestamp(a.createdAt)
    );

    requestsEmpty.hidden = sortedRequests.length !== 0;

    requestsList.innerHTML = sortedRequests.map(request => `
        <article class="rr-request-card">
            <div>
                <strong>${escapeHTML(request.orderNumber || request.orderId)}</strong>
                <p>${escapeHTML(request.reason || "Replacement request")}</p>
                <p>Submitted: ${escapeHTML(formatDate(request.createdAt))}</p>
                <p>${escapeHTML(request.adminNote || "Your request is awaiting review.")}</p>
            </div>

            <span class="rr-request-status">
                ${escapeHTML(request.status || "Submitted")}
            </span>
        </article>
    `).join("");
}


/* ==========================================
   REAL-TIME FIRESTORE LISTENERS
========================================== */

function listenToOrders() {
    if (unsubscribeOrders) unsubscribeOrders();

    const ordersQuery = query(
        collection(db, "orders"),
        where("customerId", "==", currentUser.uid)
    );

    unsubscribeOrders = onSnapshot(
        ordersQuery,
        snapshot => {
            customerOrders = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            renderEligibleOrders();
        },
        error => {
            console.error("Replacement order listener:", error);
            showError("Unable to load your delivered orders. Please try again.");
        }
    );
}


function listenToRequests() {
    if (unsubscribeRequests) unsubscribeRequests();

    requestsLoading.hidden = false;

    const requestsQuery = query(
        collection(db, "return_requests"),
        where("customerId", "==", currentUser.uid)
    );

    unsubscribeRequests = onSnapshot(
        requestsQuery,
        snapshot => {
            customerRequests = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            renderRequests();
            renderEligibleOrders();
        },
        error => {
            console.error("Replacement request listener:", error);
            requestsLoading.hidden = true;
            requestsList.innerHTML =
                '<p class="rr-error">Unable to load replacement request history.</p>';
        }
    );
}


/* ==========================================
   OPEN REQUEST FORM
========================================== */

function openReplacementModal(orderId) {
    const order = customerOrders.find(item => item.id === orderId);

    if (!order || !isReplacementEligible(order)) {
        alert("This order is no longer eligible for replacement.");
        renderEligibleOrders();
        return;
    }

    selectedOrder = order;
    previousFocus = document.activeElement;

    const products = Array.isArray(order.items) ? order.items : [];

    selectedOrderSummary.innerHTML = `
        <strong>${escapeHTML(order.orderNumber || order.id)}</strong><br>
        Delivered: ${escapeHTML(formatDate(order.deliveredAt))}<br>
        Total: ${formatCurrency(order.totalAmount)}<br>
        ${products.map(item =>
            `${escapeHTML(item.name)} × ${Number(item.quantity) || 0}`
        ).join("<br>")}
        <br><strong>${getRemainingTime(order)}</strong>
    `;

    replacementForm.reset();
    replacementError.hidden = true;

    replacementModal.hidden = false;
    document.body.classList.add("rr-modal-open");

    modalPanel.focus();
}


/* ==========================================
   CLOSE REQUEST FORM
========================================== */

function closeReplacementModal() {
    if (replacementModal.hidden) return;

    replacementModal.hidden = true;
    document.body.classList.remove("rr-modal-open");

    selectedOrder = null;
    previousFocus?.focus();
}


/* ==========================================
   SUBMIT REPLACEMENT REQUEST
========================================== */

async function submitReplacementRequest(event) {
    event.preventDefault();

    if (requestInProgress || !selectedOrder) return;

    // Recheck the time and existing request immediately
    // before attempting submission.
    if (!isReplacementEligible(selectedOrder)) {
        replacementError.textContent =
            "The replacement eligibility window has expired or a request already exists.";

        replacementError.hidden = false;
        return;
    }

    const reason =
        document.getElementById("replacementReason").value;

    const description =
        document.getElementById("replacementDescription").value.trim();

    if (!reason || description.length < 10) {
        replacementError.textContent =
            "Select a reason and provide at least 10 characters describing the issue.";

        replacementError.hidden = false;
        return;
    }

    requestInProgress = true;
    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    try {
        const orderId = selectedOrder.id;
        const orderReference = doc(db, "orders", orderId);
        const requestReference = doc(db, "return_requests", orderId);

        await runTransaction(db, async transaction => {
            const orderSnapshot = await transaction.get(orderReference);
            const requestSnapshot = await transaction.get(requestReference);

            if (!orderSnapshot.exists()) {
                throw new Error("The original order could not be found.");
            }

            if (requestSnapshot.exists()) {
                throw new Error("A replacement request already exists for this order.");
            }

            const order = orderSnapshot.data();

            if (
                order.customerId !== currentUser.uid ||
                order.status !== "Order Delivered" ||
                !order.deliveredAt
            ) {
                throw new Error("This order is not eligible for replacement.");
            }

            const deliveredAt = getTimestamp(order.deliveredAt);
            const now = Date.now();

            if (
                deliveredAt <= 0 ||
                now < deliveredAt ||
                now - deliveredAt >= REPLACEMENT_WINDOW_MS
            ) {
                throw new Error("The 32-hour replacement window has expired.");
            }

            transaction.set(requestReference, {
                orderId,
                orderNumber: order.orderNumber || orderId,
                customerId: currentUser.uid,
                customerName: order.customerName || "",
                customerEmail: currentUser.email || "",
                items: Array.isArray(order.items) ? order.items : [],
                totalAmount: Number(order.totalAmount) || 0,
                reason,
                description,
                status: "Submitted",
                adminNote: "",
                deliveredAt: order.deliveredAt,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });
        });

        closeReplacementModal();

        alert("Your replacement request has been submitted successfully.");

    } catch (error) {
        console.error("Replacement request error:", error);

        replacementError.textContent =
            error.message || "Unable to submit your replacement request.";

        replacementError.hidden = false;

    } finally {
        requestInProgress = false;
        submitButton.disabled = false;
        submitButton.textContent = "Submit Request";
    }
}


/* ==========================================
   EVENT LISTENERS
========================================== */

eligibleOrdersElement.addEventListener("click", event => {
    const button = event.target.closest("[data-replace-order]");

    if (button) {
        openReplacementModal(button.dataset.replaceOrder);
    }
});

replacementForm.addEventListener(
    "submit",
    submitReplacementRequest
);

document.getElementById("closeReplacementModal")
    .addEventListener("click", closeReplacementModal);

document.getElementById("cancelReplacement")
    .addEventListener("click", closeReplacementModal);

replacementModal.addEventListener("click", event => {
    if (event.target.hasAttribute("data-close-replacement")) {
        closeReplacementModal();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !replacementModal.hidden) {
        closeReplacementModal();
    }
});

document.getElementById("retryButton").addEventListener("click", () => {
    listenToOrders();
    listenToRequests();
});



/* ==========================================
   LOGOUT
========================================== */

const logoutButton = document.getElementById("logoutButton");

if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;

        try {
            unsubscribeOrders?.();
            unsubscribeRequests?.();

            await signOut(auth);
            window.location.replace("login.html");

        } catch (error) {
            console.error("Logout error:", error);
            alert("Unable to log out. Please try again.");

            logoutButton.disabled = false;
        }
    });
}


/* ==========================================
   INITIALIZE
========================================== */

document.getElementById("currentYear").textContent =
    new Date().getFullYear();

observeAuthState(async user => {
    if (!user) {
        window.location.replace("login.html");
        return;
    }

    currentUser = user;

    try {
        const valid = await verifyCustomer(user);

        if (!valid) return;

        listenToOrders();
        listenToRequests();

    } catch (error) {
        console.error("Replacement page initialization:", error);
        showError("Unable to initialize the replacement page.");
    }
});

// Refresh eligibility and countdown every minute.
setInterval(() => {
    if (currentUser) {
        refreshEligibility();
    }
}, 60 * 1000);

console.log("ANEKYA Return & Replacement initialized.");

