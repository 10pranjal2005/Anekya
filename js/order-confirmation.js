
import { db } from "./firebase-config.js";
import { observeAuthState } from "./auth.js";

import {
    doc,
    getDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


/* ==========================================
   DOM ELEMENTS
========================================== */

const message = document.getElementById("confirmationMessage");
const details = document.getElementById("confirmationDetails");
const actions = document.getElementById("confirmationActions");

const orderNumberElement =
    document.getElementById("confirmationOrderNumber");

const totalElement =
    document.getElementById("confirmationTotal");

const methodElement =
    document.getElementById("confirmationPaymentMethod");

const paymentStatusElement =
    document.getElementById("confirmationPaymentStatus");

const orderStatusElement =
    document.getElementById("confirmationOrderStatus");

const upiPanel = document.getElementById("upiPaymentPanel");
const upiDescription =
    document.getElementById("upiPaymentDescription");

const upiButton = document.getElementById("upiPaymentButton");

const upiModal = document.getElementById("upiPaymentModal");
const closeUPIModal = document.getElementById("closeUPIModal");

const directUPIPayButton =
    document.getElementById("directUPIPayButton");

const qrContainer = document.getElementById("upiQRCode");
const qrStatus = document.getElementById("upiQRStatus");

const modalAmount = document.getElementById("upiModalAmount");
const modalOrderReference =
    document.getElementById("upiModalOrderReference");

const modalPayee = document.getElementById("upiModalPayee");
const modalUPIId = document.getElementById("upiModalID");


/* ==========================================
   PAYMENT STATE
========================================== */

let currentOrder = null;
let currentUPISettings = null;
let paymentURI = null;


/* ==========================================
   UTILITIES
========================================== */

function formatCurrency(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(Number(amount) || 0);
}


function createUPIPaymentURI(order, settings) {

    const amount = Number(order.totalAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Invalid order amount.");
    }

    const params = new URLSearchParams({
        pa: settings.upiId.trim(),
        pn: settings.payeeName || "ANEKYA",
        am: amount.toFixed(2),
        cu: "INR",
        tn: `ANEKYA ${order.orderNumber || ""}`.trim()
    });

    return `upi://pay?${params.toString()}`;
}


/* ==========================================
   GENERATE DYNAMIC QR
========================================== */

function generatePaymentQR() {

    qrContainer.innerHTML = "";

    if (typeof window.QRCode !== "function") {
        qrStatus.textContent =
            "QR generator could not be loaded. Please use Direct UPI payment.";

        return;
    }

    if (!paymentURI) {
        qrStatus.textContent =
            "Payment details are unavailable.";

        return;
    }

    try {

        new window.QRCode(qrContainer, {
            text: paymentURI,
            width: 210,
            height: 210,
            colorDark: "#40151A",
            colorLight: "#FFFFFF",
            correctLevel: window.QRCode.CorrectLevel.M
        });

        qrStatus.textContent =
            "Your order-specific payment QR is ready.";

    } catch (error) {

        console.error("QR generation error:", error);

        qrStatus.textContent =
            "Unable to generate QR code. Please use Direct UPI payment.";
    }
}


/* ==========================================
   OPEN / CLOSE PAYMENT MODAL
========================================== */

function openUPIPaymentModal() {

    if (!paymentURI || !currentOrder || !currentUPISettings) {
        upiDescription.textContent =
            "Payment details are not available. Please contact ANEKYA.";

        return;
    }

    modalAmount.textContent =
        formatCurrency(currentOrder.totalAmount);

    modalOrderReference.textContent =
        `Order: ${currentOrder.orderNumber || ""}`;

    modalPayee.textContent =
        currentUPISettings.payeeName || "ANEKYA";

    modalUPIId.textContent =
        currentUPISettings.upiId;

    directUPIPayButton.href = paymentURI;

    generatePaymentQR();

    if (!upiModal.open) {
        upiModal.showModal();
    }
}


function closePaymentModal() {
    if (upiModal.open) {
        upiModal.close();
    }
}


upiButton.addEventListener("click", openUPIPaymentModal);

closeUPIModal.addEventListener("click", closePaymentModal);

upiModal.addEventListener("click", event => {
    if (event.target === upiModal) {
        closePaymentModal();
    }
});


/* ==========================================
   LOAD UPI PAYMENT SETTINGS
========================================== */

async function showUPIPayment(order) {

    upiPanel.hidden = false;

    try {

        const settingsSnapshot = await getDoc(
            doc(db, "payment_settings", "upi")
        );

        if (!settingsSnapshot.exists()) {
            throw new Error("UPI settings were not found.");
        }

        const settings = settingsSnapshot.data();

        if (
            settings.upiEnabled !== true ||
            typeof settings.upiId !== "string" ||
            !settings.upiId.trim()
        ) {
            throw new Error("UPI payment is currently unavailable.");
        }

        currentUPISettings = settings;

        paymentURI = createUPIPaymentURI(order, settings);

        upiDescription.textContent =
            `Pay ${formatCurrency(order.totalAmount)} to ${settings.payeeName || "ANEKYA"}. Choose Direct UPI or Dynamic QR.`;

        upiButton.hidden = false;

    } catch (error) {

        console.error("UPI details error:", error);

        upiDescription.textContent =
            error.message ||
            "Unable to load UPI details. Please contact ANEKYA.";

        upiButton.hidden = true;
    }
}


/* ==========================================
   LOAD ORDER
========================================== */

async function loadOrder(user) {

    const orderId =
        new URLSearchParams(window.location.search).get("order");

    if (!orderId) {
        message.textContent =
            "No order reference was provided.";

        return;
    }

    try {

        const orderSnapshot = await getDoc(
            doc(db, "orders", orderId)
        );

        if (!orderSnapshot.exists()) {
            message.textContent =
                "We couldn't find this order.";

            return;
        }

        const order = orderSnapshot.data();

        if (order.customerId !== user.uid) {
            message.textContent =
                "You do not have permission to view this order.";

            return;
        }

        currentOrder = order;

        orderNumberElement.textContent =
            order.orderNumber || orderId;

        totalElement.textContent =
            formatCurrency(order.totalAmount);

        methodElement.textContent =
            order.paymentMethod === "UPI"
                ? "UPI"
                : "Cash on Delivery";

        paymentStatusElement.textContent =
            order.paymentStatus || "Pending";

        orderStatusElement.textContent =
            order.status || "Order placed";

        details.hidden = false;
        actions.hidden = false;

        if (
            order.paymentMethod === "UPI" &&
            order.paymentStatus !== "Paid"
        ) {
            await showUPIPayment(order);
        }

        message.textContent =
            "Your order has been recorded. ANEKYA will verify availability and confirm the order.";

    } catch (error) {

        console.error("Order confirmation error:", error);

        message.textContent =
            "We couldn't retrieve your order details. Please try again later.";
    }
}


/* ==========================================
   AUTHENTICATION
========================================== */

observeAuthState(user => {

    if (!user) {
        window.location.replace("login.html");
        return;
    }

    loadOrder(user);

});

