
import { auth, db } from "../firebase-config.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    collection,
    doc,
    getDoc,
    onSnapshot,
    updateDoc,
    serverTimestamp,
    deleteDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

/* ==========================================
   DOM ELEMENTS
========================================== */

const adminEmail = document.getElementById("adminEmail");
const logoutButton = document.getElementById("logoutButton");

const ordersLoading = document.getElementById("ordersLoading");
const ordersError = document.getElementById("ordersError");
const ordersMessage = document.getElementById("ordersMessage");

const ordersTableWrapper =
    document.getElementById("ordersTableWrapper");

const ordersTableBody =
    document.getElementById("ordersTableBody");

const ordersEmpty = document.getElementById("ordersEmpty");

const orderSearch = document.getElementById("orderSearch");
const orderStatusFilter =
    document.getElementById("orderStatusFilter");

const paymentFilter = document.getElementById("paymentFilter");
const paymentStatusFilter =
    document.getElementById("paymentStatusFilter");


/* ==========================================
   MODAL ELEMENTS
========================================== */

const orderModal = document.getElementById("orderDetailsModal");
const closeOrderModal = document.getElementById("closeOrderModal");

const modalMessage = document.getElementById("orderModalMessage");

const newOrderStatus = document.getElementById("newOrderStatus");

const updateOrderStatusButton =
    document.getElementById("updateOrderStatusButton");

const markPaymentPaidButton =
    document.getElementById("markPaymentPaidButton");


/* ==========================================
   APPLICATION STATE
========================================== */

let currentAdmin = null;
let allOrders = [];
let selectedOrderId = null;
let unsubscribeOrders = null;
let updatingOrder = false;


/* ==========================================
   CONSTANTS
========================================== */

const ORDER_STATUSES = [
    "Order placed",
    "Order accepted",
    "Order Shipped",
    "Order Delivered"
];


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


function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}


function formatDate(timestamp) {
    if (!timestamp) return "—";

    const date = typeof timestamp.toDate === "function"
        ? timestamp.toDate()
        : new Date(timestamp);

    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    }).format(date);
}


function showModalMessage(text, isError = false) {
    modalMessage.textContent = text;
    modalMessage.classList.toggle("error-message", isError);
}


function getStatusClass(status) {
    switch (status) {
        case "Order placed":
            return "status-placed";
        case "Order accepted":
            return "status-accepted";
        case "Order Shipped":
            return "status-shipped";
        case "Order Delivered":
            return "status-delivered";
        default:
            return "";
    }
}


function getPaymentClass(status) {
    switch (status) {
        case "Paid":
            return "payment-paid";
        case "Pending":
            return "payment-pending";
        case "Unpaid":
            return "payment-unpaid";
        default:
            return "";
    }
}


function getSelectedOrder() {
    return allOrders.find(order => order.id === selectedOrderId);
}


/* ==========================================
   ADMIN AUTHORIZATION
========================================== */

async function verifyAdmin(user) {

    if (!user || !user.emailVerified) {
        return false;
    }

    const adminReference = doc(db, "admin_users", user.uid);
    const snapshot = await getDoc(adminReference);

    if (!snapshot.exists()) {
        return false;
    }

    const adminData = snapshot.data();

    return (
        adminData.active === true &&
        adminData.email === user.email &&
        adminData.role === "admin"
    );
}


/* ==========================================
   ORDER STATISTICS
========================================== */

function renderStatistics() {

    const count = status =>
        allOrders.filter(order => order.status === status).length;

    const pendingPayments = allOrders.filter(order =>
        ["Pending", "Unpaid"].includes(order.paymentStatus)
    ).length;

    document.getElementById("totalOrdersCount").textContent =
        allOrders.length;

    document.getElementById("placedOrdersCount").textContent =
        count("Order placed");

    document.getElementById("acceptedOrdersCount").textContent =
        count("Order accepted");

    document.getElementById("shippedOrdersCount").textContent =
        count("Order Shipped");

    document.getElementById("deliveredOrdersCount").textContent =
        count("Order Delivered");

    document.getElementById("pendingPaymentsCount").textContent =
        pendingPayments;
}


/* ==========================================
   RENDER ORDER TABLE
========================================== */


function renderOrders() {

    const search = orderSearch.value.trim().toLowerCase();

    const selectedStatus = orderStatusFilter.value;
    const selectedPayment = paymentFilter.value;
    const selectedPaymentStatus = paymentStatusFilter.value;

    const filteredOrders = allOrders.filter(order => {

        const searchableText = [
            order.orderNumber,
            order.customerName,
            order.customerEmail,
            order.customerPhone,
            order.customerWhatsApp
        ].join(" ").toLowerCase();

        return (
            searchableText.includes(search) &&
            (selectedStatus === "all" || order.status === selectedStatus) &&
            (selectedPayment === "all" || order.paymentMethod === selectedPayment) &&
            (selectedPaymentStatus === "all" || order.paymentStatus === selectedPaymentStatus)
        );
    });

    ordersTableBody.innerHTML = filteredOrders.map(order => {

        const orderNumber = escapeHTML(order.orderNumber || order.id);
        const customerName = escapeHTML(order.customerName || "Customer");
        const customerEmail = escapeHTML(order.customerEmail || "—");

        const paymentMethod = order.paymentMethod === "UPI" ? "UPI" : "COD";

        const status = escapeHTML(order.status || "Order placed");
        const paymentStatus = escapeHTML(order.paymentStatus || "Unpaid");

        const safeId = escapeHTML(order.id);

        return `
            <tr>
                <td>
                    <strong class="order-number">${orderNumber}</strong>
                </td>

                <td>
                    <strong>${customerName}</strong>
                    <small class="order-customer-email">${customerEmail}</small>
                </td>

                <td>${formatDate(order.createdAt)}</td>

                <td>
                    <strong>${formatCurrency(order.totalAmount)}</strong>
                </td>

                <td>
                    <span class="order-payment-method">${paymentMethod}</span>
                    <span class="payment-badge ${getPaymentClass(order.paymentStatus)}">
                        ${paymentStatus}
                    </span>
                </td>

                <td>
                    <span class="order-status-badge ${getStatusClass(order.status)}">
                        ${status}
                    </span>
                </td>

                <td>
                    <div class="order-table-actions">
                        <button
                            type="button"
                            class="table-action"
                            data-order-id="${safeId}">
                            View Details
                        </button>

                        <button
                            type="button"
                            class="table-action delete-order-button"
                            data-delete-order-id="${safeId}">
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");

    ordersEmpty.hidden = filteredOrders.length !== 0;
}



/* ==========================================
   LIVE FIRESTORE ORDERS
========================================== */

function listenToOrders() {

    if (unsubscribeOrders) {
        unsubscribeOrders();
    }

    ordersLoading.hidden = false;
    ordersError.hidden = true;

    unsubscribeOrders = onSnapshot(
        collection(db, "orders"),

        snapshot => {

            allOrders = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            allOrders.sort((a, b) => {
                const dateA = a.createdAt?.toMillis?.() || 0;
                const dateB = b.createdAt?.toMillis?.() || 0;

                return dateB - dateA;
            });

            ordersLoading.hidden = true;
            ordersError.hidden = true;
            ordersTableWrapper.hidden = false;

            renderStatistics();
            renderOrders();

            // Refresh an open order's data without closing its dialog.
            if (selectedOrderId && orderModal.open) {
                const updatedOrder = getSelectedOrder();

                if (updatedOrder) {
                    populateOrderDetails(updatedOrder);
                } else {
                    closeOrderDetails();
                }
            }
        },

        error => {

            console.error("Live orders listener error:", error);

            ordersLoading.hidden = true;
            ordersTableWrapper.hidden = true;
            ordersError.hidden = false;

            ordersError.textContent =
                "Unable to load orders. Check your Firestore permissions and connection.";
        }
    );
}


/* ==========================================
   ORDER DETAILS
========================================== */

function populateOrderDetails(order) {

    document.getElementById("orderModalTitle").textContent =
        order.orderNumber || order.id;

    document.getElementById("detailCustomerName").textContent =
        order.customerName || "—";

    document.getElementById("detailCustomerEmail").textContent =
        order.customerEmail || "—";

    document.getElementById("detailCustomerPhone").textContent =
        order.customerPhone || "—";

    document.getElementById("detailCustomerWhatsApp").textContent =
        order.customerWhatsApp || "—";


    const address = order.deliveryAddress || {};

    const addressText = [
        address.fullName,
        address.phone ? `Phone: ${address.phone}` : "",
        address.addressLine1,
        address.addressLine2,
        address.city,
        address.state,
        address.pincode
    ].filter(Boolean).join("\n");

    document.getElementById("detailDeliveryAddress").textContent =
        addressText || "No delivery address available.";

    const mapsLink = document.getElementById("detailMapsLink");
    const mapsURL = address.googleMapsLink || "";

    if (
        /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.app\.goo\.gl\/)/i.test(mapsURL)
    ) {
        mapsLink.href = mapsURL;
        mapsLink.hidden = false;
    } else {
        mapsLink.removeAttribute("href");
        mapsLink.hidden = true;
    }


    const itemsContainer =
        document.getElementById("detailOrderItems");

    const items = Array.isArray(order.items) ? order.items : [];

    itemsContainer.innerHTML = items.length
        ? items.map(item => `
            <article class="order-detail-product">
                <div>
                    <strong>${escapeHTML(item.name || "Product")}</strong>
                    <span>Quantity: ${Number(item.quantity) || 0}</span>
                </div>

                <strong>
                    ${formatCurrency(item.lineTotal)}
                </strong>
            </article>
        `).join("")
        : "<p>No product details found.</p>";


    document.getElementById("detailPaymentMethod").textContent =
        order.paymentMethod === "UPI"
            ? "UPI"
            : "Cash on Delivery";

    document.getElementById("detailPaymentStatus").textContent =
        order.paymentStatus || "Unpaid";

    document.getElementById("detailPaymentVerificationStatus").textContent =
        order.paymentStatus || "Unpaid";

    document.getElementById("detailSubtotal").textContent =
        formatCurrency(order.subtotal);

    document.getElementById("detailCODCharge").textContent =
        formatCurrency(order.codCharge);

    document.getElementById("detailTotal").textContent =
        formatCurrency(order.totalAmount);


    newOrderStatus.value =
        ORDER_STATUSES.includes(order.status)
            ? order.status
            : "Order placed";


    const paymentIsPaid = order.paymentStatus === "Paid";

    markPaymentPaidButton.disabled = paymentIsPaid;

    markPaymentPaidButton.textContent = paymentIsPaid
        ? "Payment Verified"
        : "Mark Payment as Paid";

    markPaymentPaidButton.classList.toggle(
        "payment-verified-button",
        paymentIsPaid
    );

    showModalMessage("");
}


function openOrderDetails(orderId) {

    const order = allOrders.find(item => item.id === orderId);

    if (!order) return;

    selectedOrderId = orderId;

    populateOrderDetails(order);

    if (!orderModal.open) {
        orderModal.showModal();
    }
}


function closeOrderDetails() {

    if (orderModal.open) {
        orderModal.close();
    }

    selectedOrderId = null;
    updatingOrder = false;

    updateOrderStatusButton.disabled = false;
    markPaymentPaidButton.disabled = false;
}


/* ==========================================
   UPDATE ORDER STATUS
========================================== */

async function saveOrderStatus() {

    if (updatingOrder) return;

    const order = getSelectedOrder();

    if (!order) {
        showModalMessage("Order not found.", true);
        return;
    }

    const newStatus = newOrderStatus.value;

    // UPI orders must be paid before acceptance.
if (
    order.paymentMethod === "UPI" &&
    newStatus !== "Order placed" &&
    order.paymentStatus !== "Paid"
) {
    showModalMessage(
        "UPI payment must be verified before accepting this order.",
        true
    );

    newOrderStatus.value = order.status;
    return;
}

// No order can be delivered until payment is received.
if (
    newStatus === "Order Delivered" &&
    order.paymentStatus !== "Paid"
) {
    showModalMessage(
        order.paymentMethod === "COD"
            ? "Please collect the COD amount and mark payment as Paid before delivery."
            : "Please verify the UPI payment before delivery.",
        true
    );

    newOrderStatus.value = order.status;
    return;
}

    if (!ORDER_STATUSES.includes(newStatus)) {
        showModalMessage("Please select a valid order status.", true);
        return;
    }

    if (order.status === newStatus) {
        showModalMessage("This order already has that status.");
        return;
    }

    const currentIndex = ORDER_STATUSES.indexOf(order.status);
    const newIndex = ORDER_STATUSES.indexOf(newStatus);

    if (currentIndex === -1 || newIndex !== currentIndex + 1) {
        showModalMessage(
            "Please follow the order sequence. Move to the next status only.",
            true
        );

        newOrderStatus.value = ORDER_STATUSES.includes(order.status)
            ? order.status
            : "Order placed";

        return;
    }

    const confirmed = window.confirm(
        `Update ${order.orderNumber || order.id} to "${newStatus}"?`
    );

    if (!confirmed) return;

    updatingOrder = true;
    updateOrderStatusButton.disabled = true;
    updateOrderStatusButton.textContent = "Updating...";

    try {

        const updateData = {
    status: newStatus,
    updatedAt: serverTimestamp()
};

// Record the exact delivery timestamp only when
// the order transitions to Order Delivered.
if (newStatus === "Order Delivered") {
    updateData.deliveredAt = serverTimestamp();
}

await updateDoc(
    doc(db, "orders", order.id),
    updateData
);

        showModalMessage("Order status updated successfully.");

    } catch (error) {

        console.error("Order status update error:", error);

        showModalMessage(
            "Unable to update order status. Please try again.",
            true
        );

    } finally {

        updatingOrder = false;
        updateOrderStatusButton.disabled = false;
        updateOrderStatusButton.textContent = "Update Status";
    }
}


/* ==========================================
   VERIFY PAYMENT
========================================== */

async function markPaymentAsPaid() {

    if (updatingOrder) return;

    const order = getSelectedOrder();

    if (!order) {
        showModalMessage("Order not found.", true);
        return;
    }

    if (order.paymentStatus === "Paid") {
        showModalMessage("This payment is already marked as Paid.");
        return;
    }

    const confirmed = window.confirm(
        `Have you verified receipt of ${formatCurrency(order.totalAmount)} for ${order.orderNumber || order.id} in ANEKYA's receiving account or confirmed cash collection?`
    );

    if (!confirmed) return;

    updatingOrder = true;
    markPaymentPaidButton.disabled = true;
    markPaymentPaidButton.textContent = "Updating...";

    try {

        await updateDoc(
            doc(db, "orders", order.id),
            {
                paymentStatus: "Paid",
                updatedAt: serverTimestamp()
            }
        );

        showModalMessage(
            "Payment status updated to Paid."
        );

    } catch (error) {

        console.error("Payment verification update error:", error);

        showModalMessage(
            "Unable to update payment status. Please try again.",
            true
        );

    } finally {

        updatingOrder = false;
        markPaymentPaidButton.disabled = false;
        markPaymentPaidButton.textContent = "Mark Payment as Paid";
    }
}


/* ==========================================
   DELETE ORDER
========================================== */

async function deleteOrder(orderId) {

    const order = allOrders.find(item => item.id === orderId);

    if (!order) {
        ordersMessage.textContent = "Order not found.";
        return;
    }

    const confirmed = window.confirm(
        `Are you sure you want to permanently delete order ${
            order.orderNumber || order.id
        }?\n\nCustomer: ${order.customerName || "Customer"}\nAmount: ${
            formatCurrency(order.totalAmount)
        }\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    ordersMessage.textContent = "Deleting order...";

    try {

        await deleteDoc(doc(db, "orders", orderId));

        ordersMessage.textContent =
            `Order ${order.orderNumber || order.id} deleted successfully.`;

        if (selectedOrderId === orderId && orderModal.open) {
            closeOrderDetails();
        }

    } catch (error) {

        console.error("Order deletion error:", error);

        ordersMessage.textContent =
            "Unable to delete this order. Please check administrator permissions and try again.";
    }
}


/* ==========================================
   EVENT LISTENERS
========================================== */

[
    orderSearch,
    orderStatusFilter,
    paymentFilter,
    paymentStatusFilter
].forEach(element => {
    element.addEventListener("input", renderOrders);
    element.addEventListener("change", renderOrders);
});


ordersTableBody.addEventListener("click", event => {

    const deleteButton = event.target.closest("[data-delete-order-id]");

    if (deleteButton) {
        deleteOrder(deleteButton.dataset.deleteOrderId);
        return;
    }

    const viewButton = event.target.closest("[data-order-id]");

    if (viewButton) {
        openOrderDetails(viewButton.dataset.orderId);
    }
});

closeOrderModal.addEventListener("click", closeOrderDetails);

orderModal.addEventListener("click", event => {
    if (event.target === orderModal) {
        closeOrderDetails();
    }
});

orderModal.addEventListener("close", () => {
    selectedOrderId = null;
});


updateOrderStatusButton.addEventListener(
    "click",
    saveOrderStatus
);

markPaymentPaidButton.addEventListener(
    "click",
    markPaymentAsPaid
);


logoutButton.addEventListener("click", async () => {

    try {

        if (unsubscribeOrders) {
            unsubscribeOrders();
        }

        await signOut(auth);

        window.location.replace("login.html");

    } catch (error) {

        console.error("Admin logout error:", error);

        ordersMessage.textContent =
            "Unable to sign out. Please try again.";
    }
});


/* ==========================================
   INITIALIZE ADMIN ORDER MANAGEMENT
========================================== */

onAuthStateChanged(auth, async user => {

    if (!user) {
        window.location.replace("login.html");
        return;
    }

    try {

        const authorized = await verifyAdmin(user);

        if (!authorized) {

            await signOut(auth);

            window.location.replace("login.html");

            return;
        }

        currentAdmin = user;

        adminEmail.textContent = currentAdmin.email;

        listenToOrders();

    } catch (error) {

        console.error("Order management authorization error:", error);

        ordersLoading.hidden = true;
        ordersError.hidden = false;

        ordersError.textContent =
            "Unable to verify administrator access. Please sign in again.";
    }
});


console.log("ANEKYA order management initialized.");
