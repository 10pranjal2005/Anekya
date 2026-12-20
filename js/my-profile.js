
/* =====================================================
   ANEKYA - CUSTOMER PROFILE & ORDER TRACKING
   Firebase Spark-compatible
===================================================== */

import { auth, db } from "./firebase-config.js";
import { observeAuthState } from "./auth.js";

import {
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    doc,
    getDoc,
    getDocs,
    collection,
    query,
    where,
    orderBy,
    onSnapshot,
    addDoc,
    updateDoc,
    deleteDoc,
    writeBatch,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


/* ==========================================
   DOM ELEMENTS
========================================== */

const customerNameElement = document.getElementById("customerName");

const totalOrdersElement = document.getElementById("totalOrders");
const activeOrdersElement = document.getElementById("activeOrders");
const deliveredOrdersElement = document.getElementById("deliveredOrders");

const loadingElement = document.getElementById("ordersLoading");
const errorElement = document.getElementById("ordersError");
const errorMessageElement = document.getElementById("ordersErrorMessage");
const emptyElement = document.getElementById("ordersEmpty");
const ordersListElement = document.getElementById("ordersList");

const retryButton = document.getElementById("retryOrdersButton");
const logoutButton = document.getElementById("logoutButton");

const orderModal = document.getElementById("orderModal");
const modalPanel = orderModal.querySelector(".order-modal-panel");
const closeOrderModalButton = document.getElementById("closeOrderModal");
const orderDetailsContent = document.getElementById("orderDetailsContent");

/* ADDRESS MANAGEMENT DOM */

const addressesLoading = document.getElementById("addressesLoading");
const addressesEmpty = document.getElementById("addressesEmpty");
const addressesList = document.getElementById("addressesList");

const addressModal = document.getElementById("addressModal");
const addressModalPanel = addressModal.querySelector(".order-modal-panel");

const addressForm = document.getElementById("addressForm");
const addressFormError = document.getElementById("addressFormError");
const addressMessage = document.getElementById("addressMessage");

const addAddressButton = document.getElementById("addAddressButton");
const addFirstAddressButton = document.getElementById("addFirstAddressButton");
const closeAddressModalButton = document.getElementById("closeAddressModal");
const cancelAddressButton = document.getElementById("cancelAddressButton");
const saveAddressButton = document.getElementById("saveAddressButton");

let savedAddresses = [];
let addressBeingSaved = false;
let addressFocusBeforeModal = null;
let addressMessageTimeout = null;

/* ==========================================
   APPLICATION STATE
========================================== */

let currentUser = null;
let allOrders = [];
let unsubscribeOrders = null;
let previouslyFocusedElement = null;


/* ==========================================
   CONSTANTS
========================================== */

const ORDER_STATUSES = [
    "Order placed",
    "Order accepted",
    "Order Shipped",
    "Order Delivered"
];

const PLACEHOLDER_IMAGE =
    "https://placehold.co/200x200/F9EBDD/641D25?text=ANEKYA";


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
    if (!timestamp) return "Date unavailable";

    let date;

    if (typeof timestamp.toDate === "function") {
        date = timestamp.toDate();
    } else if (timestamp instanceof Date) {
        date = timestamp;
    } else {
        date = new Date(timestamp);
    }

    if (Number.isNaN(date.getTime())) {
        return "Date unavailable";
    }

    return new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
    }).format(date);
}


function getStatusIndex(status) {
    return ORDER_STATUSES.indexOf(status);
}


function getStatusClass(status) {
    if (status === "Order Delivered") return "status-delivered";
    if (status === "Order Shipped") return "status-shipped";
    if (status === "Order accepted") return "status-accepted";

    return "";
}


function getPaymentClass(status) {
    if (status === "Paid") return "paid";
    if (status === "Pending") return "pending";

    return "unpaid";
}


function showLoading() {
    loadingElement.hidden = false;
    errorElement.hidden = true;
    emptyElement.hidden = true;
    ordersListElement.innerHTML = "";
}


function showError(message) {
    loadingElement.hidden = true;
    emptyElement.hidden = true;
    ordersListElement.innerHTML = "";

    errorMessageElement.textContent = message;
    errorElement.hidden = false;
}


function hideLoading() {
    loadingElement.hidden = true;
    errorElement.hidden = true;
}


/* ==========================================
   CUSTOMER AUTHENTICATION
========================================== */


async function verifyCustomer(user) {
    const userReference = doc(db, "users", user.uid);
    const userSnapshot = await getDoc(userReference);

    if (!userSnapshot.exists()) {
        window.location.replace("login.html");
        return false;
    }

    const userData = userSnapshot.data();

    if (userData.profileCompleted !== true) {
        window.location.replace("login.html");
        return false;
    }

    const customerName =
        userData.name ||
        userData.fullName ||
        user.displayName ||
        user.email?.split("@")[0] ||
        "Customer";

    customerNameElement.textContent = customerName;

    return true;
}


/* ==========================================
   ORDER SUMMARY STATISTICS
========================================== */

function renderStatistics() {
    const total = allOrders.length;

    const delivered = allOrders.filter(
        order => order.status === "Order Delivered"
    ).length;

    const active = allOrders.filter(
        order => order.status !== "Order Delivered"
    ).length;

    totalOrdersElement.textContent = total;
    activeOrdersElement.textContent = active;
    deliveredOrdersElement.textContent = delivered;
}


/* ==========================================
   ORDER CARD
========================================== */

function renderOrderCard(order) {
    const items = Array.isArray(order.items) ? order.items : [];
    const firstItem = items[0];

    const itemCount = Number(order.itemCount) ||
        items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    const image = firstItem?.imageUrl || PLACEHOLDER_IMAGE;

    const paymentStatus = order.paymentStatus || "Unpaid";
    const paymentMethod = order.paymentMethod || "Not specified";

    const status = order.status || "Order placed";

    const extraProducts = items.length > 1
        ? `<span class="more-products">+ ${items.length - 1} more item(s)</span>`
        : "";

    return `
        <article class="order-card">

            <div class="order-card-header">
                <div>
                    <p class="order-reference">
                        ${escapeHTML(order.orderNumber || order.id)}
                    </p>
                    <p class="order-date">
                        Placed on ${escapeHTML(formatDate(order.createdAt))}
                    </p>
                </div>

                <span class="order-status ${getStatusClass(status)}">
                    ${escapeHTML(status)}
                </span>
            </div>

            <div class="order-products-preview">
                <img
                    class="order-product-thumb"
                    src="${escapeHTML(image)}"
                    alt="${escapeHTML(firstItem?.name || "ANEKYA product")}"
                    onerror="this.onerror=null;this.src='${PLACEHOLDER_IMAGE}'"
                >

                <div class="order-product-copy">
                    <strong>
                        ${escapeHTML(firstItem?.name || "Order items")}
                    </strong>
                    <p>
                        ${itemCount} item(s) · ${escapeHTML(paymentMethod)}
                    </p>
                </div>

                ${extraProducts}
            </div>

            <div class="order-card-bottom">
                <div>
                    <span class="order-total-label">Total Amount</span>
                    <strong class="order-total">
                        ${formatCurrency(order.totalAmount)}
                    </strong>
                    <p class="payment-label ${getPaymentClass(paymentStatus)}">
                        ${escapeHTML(paymentStatus)} · ${escapeHTML(paymentMethod)}
                    </p>
                </div>

                <div class="order-card-actions">
                    <button
                        type="button"
                        class="view-order-button"
                        data-order-id="${escapeHTML(order.id)}"
                    >
                        View Details
                    </button>
                </div>
            </div>

        </article>
    `;
}


/* ==========================================
   RENDER ALL CUSTOMER ORDERS
========================================== */

function renderOrders() {
    hideLoading();

    renderStatistics();

    if (allOrders.length === 0) {
        ordersListElement.innerHTML = "";
        emptyElement.hidden = false;
        return;
    }

    emptyElement.hidden = true;

    ordersListElement.innerHTML = allOrders
        .map(renderOrderCard)
        .join("");

    if (window.lucide) {
        window.lucide.createIcons();
    }
}


/* ==========================================
   DELIVERY TRACKER
========================================== */

function renderDeliveryTracker(status) {
    const currentIndex = getStatusIndex(status);

    if (currentIndex === -1) {
        return `
            <div class="tracker-note">
                Current order status: ${escapeHTML(status || "Unavailable")}
            </div>
        `;
    }

    const icons = [
        "clipboard-check",
        "package-check",
        "truck",
        "check-circle"
    ];

    const labels = [
        "Order placed",
        "Order accepted",
        "Order shipped",
        "Delivered"
    ];

    return `
        <div class="tracker" aria-label="Order delivery progress">

            ${ORDER_STATUSES.map((step, index) => {
                const complete = index <= currentIndex;
                const current = index === currentIndex;

                return `
                    <div class="tracker-step
                        ${complete ? "complete" : ""}
                        ${current ? "current" : ""}"
                        ${current ? 'aria-current="step"' : ""}>

                        <div class="tracker-dot">
                            <i data-lucide="${icons[index]}"></i>
                        </div>

                        <span>${labels[index]}</span>
                    </div>
                `;
            }).join("")}

        </div>

        <p class="tracker-note">
            ${
                currentIndex === 3
                    ? "Your order has been delivered. Thank you for shopping with ANEKYA!"
                    : `Your order is currently at: ${escapeHTML(status)}.`
            }
        </p>
    `;
}


/* ==========================================
   ORDER DETAILS MODAL
========================================== */

function renderOrderDetails(order) {
    const items = Array.isArray(order.items) ? order.items : [];

    const address = order.deliveryAddress || {};

    const addressText = [
        address.addressLine1,
        address.addressLine2,
        address.city,
        address.state,
        address.pincode
    ].filter(Boolean).join(", ");

    const productHTML = items.map(item => `
        <div class="detail-product">

            <img
                src="${escapeHTML(item.imageUrl || PLACEHOLDER_IMAGE)}"
                alt="${escapeHTML(item.name || "ANEKYA product")}"
                onerror="this.onerror=null;this.src='${PLACEHOLDER_IMAGE}'"
            >

            <div class="detail-product-copy">
                <strong>${escapeHTML(item.name || "Product")}</strong>
                <p>
                    Quantity: ${Number(item.quantity) || 0}
                    × ${formatCurrency(item.sellingPrice)}
                </p>
            </div>

            <strong class="detail-product-price">
                ${formatCurrency(item.lineTotal)}
            </strong>

        </div>
    `).join("");

    const paymentStatus = order.paymentStatus || "Unpaid";
    const paymentMethod = order.paymentMethod || "Not specified";

    orderDetailsContent.innerHTML = `

        <div class="details-meta">

            <div class="details-meta-item">
                <span>Order Reference</span>
                <strong>${escapeHTML(order.orderNumber || order.id)}</strong>
            </div>

            <div class="details-meta-item">
                <span>Order Date</span>
                <strong>${escapeHTML(formatDate(order.createdAt))}</strong>
            </div>

            <div class="details-meta-item">
                <span>Order Status</span>
                <strong>${escapeHTML(order.status || "Order placed")}</strong>
            </div>

            <div class="details-meta-item">
                <span>Payment Status</span>
                <strong>${escapeHTML(paymentStatus)}</strong>
            </div>

        </div>

        <h3 class="details-section-title">Delivery Progress</h3>

        ${renderDeliveryTracker(order.status)}

        <h3 class="details-section-title">Products Ordered</h3>

        <div>
            ${productHTML || "<p>No product details available.</p>"}
        </div>

        <h3 class="details-section-title">Payment Summary</h3>

        <div class="payment-detail">
            <span>Subtotal</span>
            <strong>${formatCurrency(order.subtotal)}</strong>
        </div>

        <div class="payment-detail">
            <span>Delivery Charge</span>
            <strong>${formatCurrency(order.deliveryCharge)}</strong>
        </div>

        <div class="payment-detail">
            <span>COD Charge</span>
            <strong>${formatCurrency(order.codCharge)}</strong>
        </div>

        <div class="payment-detail">
            <span>Payment Method</span>
            <strong>${escapeHTML(paymentMethod)}</strong>
        </div>

        <div class="payment-detail">
            <span>Payment Status</span>
            <strong>${escapeHTML(paymentStatus)}</strong>
        </div>

        <div class="details-total">
            <span>Total Amount</span>
            <strong>${formatCurrency(order.totalAmount)}</strong>
        </div>

        <h3 class="details-section-title">Delivery Address</h3>

        <div class="address-box">
            <strong>${escapeHTML(address.fullName || order.customerName || "Customer")}</strong>
            <br>
            ${escapeHTML(addressText || "Address unavailable")}
            <br>
            Phone: ${escapeHTML(address.phone || order.customerPhone || "Not available")}
            <br>
            WhatsApp: ${escapeHTML(address.whatsapp || order.customerWhatsApp || "Not available")}

            ${
                address.googleMapsLink
                    ? `<br><a href="${escapeHTML(address.googleMapsLink)}"
                         target="_blank" rel="noopener noreferrer">
                         View delivery location
                       </a>`
                    : ""
            }
        </div>
    `;

    if (window.lucide) {
        window.lucide.createIcons();
    }
}


function openOrderDetails(orderId) {
    const order = allOrders.find(item => item.id === orderId);

    if (!order) return;

    previouslyFocusedElement = document.activeElement;

    document.getElementById("modalOrderTitle").textContent =
        `Order ${order.orderNumber || order.id}`;

    renderOrderDetails(order);

    orderModal.hidden = false;
    document.body.classList.add("modal-open");

    modalPanel.focus();
}


function closeOrderDetails() {
    if (orderModal.hidden) return;

    orderModal.hidden = true;
    document.body.classList.remove("modal-open");

    if (previouslyFocusedElement) {
        previouslyFocusedElement.focus();
    }
}


/* ==========================================
   REAL-TIME CUSTOMER ORDER LISTENER
========================================== */

function listenToCustomerOrders() {
    if (unsubscribeOrders) {
        unsubscribeOrders();
        unsubscribeOrders = null;
    }

    showLoading();

    const ordersReference = collection(db, "orders");

    const customerOrdersQuery = query(
        ordersReference,
        where("customerId", "==", currentUser.uid),
        orderBy("createdAt", "desc")
    );

    unsubscribeOrders = onSnapshot(
        customerOrdersQuery,

        snapshot => {
            allOrders = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            renderOrders();
        },

        error => {
            console.error("Customer orders listener error:", error);

            showError(
                "We couldn't load your order history. Please refresh the page and try again."
            );
        }
    );
}


/* ==========================================
   CUSTOMER ADDRESS MANAGEMENT
========================================== */

function getAddressFormData() {
    return {
        fullName: document.getElementById("addressFullName").value.trim(),
        phone: document.getElementById("addressPhone").value.trim(),
        whatsapp: document.getElementById("addressWhatsApp").value.trim(),
        addressLine1: document.getElementById("addressLine1").value.trim(),
        addressLine2: document.getElementById("addressLine2").value.trim(),
        city: document.getElementById("addressCity").value.trim(),
        state: document.getElementById("addressState").value.trim(),
        pincode: document.getElementById("addressPincode").value.trim(),
        googleMapsLink: document.getElementById("addressMapsLink").value.trim(),
        isDefault: document.getElementById("addressIsDefault").checked
    };
}


function validateGoogleMapsURL(value) {
    try {
        const url = new URL(value);

        if (url.protocol !== "https:") return false;

        const host = url.hostname.toLowerCase();

        const allowedHosts = [
            "maps.app.goo.gl",
            "goo.gl",
            "google.com",
            "www.google.com",
            "maps.google.com",
            "maps.google.co.in",
            "www.google.co.in"
        ];

        if (!allowedHosts.includes(host)) return false;

        if (host === "goo.gl") {
            return url.pathname.startsWith("/maps");
        }

        if (
            host === "google.com" ||
            host === "www.google.com" ||
            host === "maps.google.com" ||
            host === "maps.google.co.in" ||
            host === "www.google.co.in"
        ) {
            return url.pathname.startsWith("/maps");
        }

        return true;

    } catch {
        return false;
    }
}


function validateAddress(data) {
    if (
        !data.fullName ||
        !data.phone ||
        !data.whatsapp ||
        !data.addressLine1 ||
        !data.city ||
        !data.state ||
        !data.pincode ||
        !data.googleMapsLink
    ) {
        return "Please complete all mandatory address fields.";
    }

    if (!/^[6-9]\d{9}$/.test(data.phone)) {
        return "Enter a valid 10-digit Indian phone number.";
    }

    if (!/^[6-9]\d{9}$/.test(data.whatsapp)) {
        return "Enter a valid 10-digit Indian WhatsApp number.";
    }

    if (!/^[1-9]\d{5}$/.test(data.pincode)) {
        return "Enter a valid 6-digit Indian pincode.";
    }

    if (!validateGoogleMapsURL(data.googleMapsLink)) {
        return "Please enter a valid HTTPS Google Maps sharing link. Short links from maps.app.goo.gl are accepted.";
    }

    return "";
}


function showAddressMessage(message, isError = false) {
    clearTimeout(addressMessageTimeout);

    addressMessage.textContent = message;
    addressMessage.classList.toggle("error", isError);
    addressMessage.hidden = false;

    addressMessageTimeout = setTimeout(() => {
        addressMessage.hidden = true;
    }, 5000);
}


function openAddressModal(address = null) {
    addressFocusBeforeModal = document.activeElement;

    addressForm.reset();
    addressFormError.hidden = true;
    addressFormError.textContent = "";

    document.getElementById("editingAddressId").value =
        address?.id || "";

    document.getElementById("addressModalTitle").textContent =
        address ? "Edit Address" : "Add New Address";

    saveAddressButton.textContent =
        address ? "Update Address" : "Save Address";

    if (address) {
        document.getElementById("addressFullName").value =
            address.fullName || "";

        document.getElementById("addressPhone").value =
            address.phone || "";

        document.getElementById("addressWhatsApp").value =
            address.whatsapp || "";

        document.getElementById("addressLine1").value =
            address.addressLine1 || "";

        document.getElementById("addressLine2").value =
            address.addressLine2 || "";

        document.getElementById("addressCity").value =
            address.city || "";

        document.getElementById("addressState").value =
            address.state || "";

        document.getElementById("addressPincode").value =
            address.pincode || "";

        document.getElementById("addressMapsLink").value =
            address.googleMapsLink || "";

        document.getElementById("addressIsDefault").checked =
            address.isDefault === true;
    } else {
        document.getElementById("addressIsDefault").checked =
            savedAddresses.length === 0;
    }

    addressModal.hidden = false;
    document.body.classList.add("modal-open");
    addressModalPanel.focus();
}


function closeAddressModal() {
    if (addressModal.hidden) return;

    addressModal.hidden = true;
    document.body.classList.remove("modal-open");

    addressFocusBeforeModal?.focus();
}


function renderAddresses() {
    addressesLoading.hidden = true;

    if (savedAddresses.length === 0) {
        addressesEmpty.hidden = false;
        addressesList.innerHTML = "";
        return;
    }

    addressesEmpty.hidden = true;

    addressesList.innerHTML = savedAddresses.map(address => {
        const addressText = [
            address.addressLine1,
            address.addressLine2,
            address.city,
            address.state,
            address.pincode
        ].filter(Boolean).join(", ");

        return `
            <article class="address-card">

                <div class="address-card-top">
                    <strong>${escapeHTML(address.fullName)}</strong>

                    ${
                        address.isDefault
                            ? '<span class="address-default-badge">DEFAULT ADDRESS</span>'
                            : ""
                    }
                </div>

                <p>${escapeHTML(addressText)}</p>

                <p>Phone: ${escapeHTML(address.phone)}</p>
                <p>WhatsApp: ${escapeHTML(address.whatsapp)}</p>

                <a class="address-map-link"
                   href="${escapeHTML(address.googleMapsLink)}"
                   target="_blank"
                   rel="noopener noreferrer">
                    <i data-lucide="map-pin"></i>
                    View Google Maps Location
                </a>

                <div class="address-card-actions">

                    <button type="button"
                            data-edit-address="${escapeHTML(address.id)}">
                        Edit Address
                    </button>

                    ${
                        !address.isDefault
                            ? `<button type="button"
                                  data-default-address="${escapeHTML(address.id)}">
                                  Set as Default
                               </button>`
                            : ""
                    }

                    <button type="button"
                            class="address-delete-button"
                            data-delete-address="${escapeHTML(address.id)}">
                        Delete
                    </button>

                </div>

            </article>
        `;
    }).join("");

    if (window.lucide) {
        window.lucide.createIcons();
    }
}


/* ==========================================
   LOAD CUSTOMER ADDRESSES
========================================== */

async function loadCustomerAddresses() {
    addressesLoading.hidden = false;
    addressesEmpty.hidden = true;

    const reference = collection(
        db,
        "users",
        currentUser.uid,
        "addresses"
    );

    const snapshot = await getDocs(reference);

    savedAddresses = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
    }));

    savedAddresses.sort((a, b) => {
        if (a.isDefault !== b.isDefault) {
            return a.isDefault ? -1 : 1;
        }

        return (a.fullName || "").localeCompare(b.fullName || "");
    });

    renderAddresses();
}


/* ==========================================
   SAVE NEW OR UPDATED ADDRESS
========================================== */

async function saveCustomerAddress(event) {
    event.preventDefault();

    if (addressBeingSaved || !currentUser) return;

    const data = getAddressFormData();
    const validationError = validateAddress(data);

    if (validationError) {
        addressFormError.textContent = validationError;
        addressFormError.hidden = false;
        return;
    }

    const editingId =
        document.getElementById("editingAddressId").value;

    addressBeingSaved = true;
    saveAddressButton.disabled = true;
    saveAddressButton.textContent = "Saving...";

    try {
        const addressCollection = collection(
            db,
            "users",
            currentUser.uid,
            "addresses"
        );

        const batch = writeBatch(db);

        // Only one saved address can be the default.
        if (data.isDefault) {
            savedAddresses.forEach(address => {
                if (address.id !== editingId && address.isDefault) {
                    batch.update(
                        doc(db, "users", currentUser.uid, "addresses", address.id),
                        {
                            isDefault: false,
                            updatedAt: serverTimestamp()
                        }
                    );
                }
            });
        }

        const payload = {
            ...data,
            updatedAt: serverTimestamp()
        };

        if (editingId) {
            const existing = savedAddresses.find(
                item => item.id === editingId
            );

            if (!existing) {
                throw new Error("The address could not be found.");
            }

            batch.update(
                doc(db, "users", currentUser.uid, "addresses", editingId),
                payload
            );

        } else {
            const newAddressReference = doc(addressCollection);

            batch.set(newAddressReference, {
                ...payload,
                createdAt: serverTimestamp()
            });
        }

        await batch.commit();

        closeAddressModal();

        await loadCustomerAddresses();

        showAddressMessage(
            editingId
                ? "Your delivery address has been updated."
                : "Your new delivery address has been saved."
        );

    } catch (error) {
        console.error("Address save error:", error);

        addressFormError.textContent =
            error.message || "Unable to save your address. Please try again.";

        addressFormError.hidden = false;

    } finally {
        addressBeingSaved = false;
        saveAddressButton.disabled = false;

        saveAddressButton.textContent =
            editingId ? "Update Address" : "Save Address";
    }
}


/* ==========================================
   SET DEFAULT ADDRESS
========================================== */

async function setDefaultAddress(addressId) {
    const selected = savedAddresses.find(
        item => item.id === addressId
    );

    if (!selected || selected.isDefault) return;

    try {
        const batch = writeBatch(db);

        savedAddresses.forEach(address => {
            const reference = doc(
                db,
                "users",
                currentUser.uid,
                "addresses",
                address.id
            );

            batch.update(reference, {
                isDefault: address.id === addressId,
                updatedAt: serverTimestamp()
            });
        });

        await batch.commit();

        await loadCustomerAddresses();

        showAddressMessage("Your default delivery address has been changed.");

    } catch (error) {
        console.error("Default address update error:", error);

        showAddressMessage(
            "Unable to update your default address.",
            true
        );
    }
}


/* ==========================================
   DELETE ADDRESS
========================================== */

async function deleteCustomerAddress(addressId) {
    const address = savedAddresses.find(
        item => item.id === addressId
    );

    if (!address) return;

    if (savedAddresses.length === 1) {
        alert(
            "You must keep at least one saved address. Add another address before deleting this one."
        );
        return;
    }

    const confirmed = window.confirm(
        `Delete the delivery address for ${address.fullName}?`
    );

    if (!confirmed) return;

    try {
        await deleteDoc(
            doc(
                db,
                "users",
                currentUser.uid,
                "addresses",
                addressId
            )
        );

        await loadCustomerAddresses();

        showAddressMessage("The delivery address has been deleted.");

    } catch (error) {
        console.error("Address deletion error:", error);

        showAddressMessage(
            "Unable to delete this address. Please try again.",
            true
        );
    }
}

/* ==========================================
   INITIALIZE CUSTOMER PROFILE
========================================== */

async function initializeProfile(user) {
    currentUser = user;

    showLoading();

    addressesLoading.hidden = false;
    addressesEmpty.hidden = true;
    addressesList.innerHTML = "";

    try {
        const validProfile = await verifyCustomer(user);

        if (!validProfile) return;

        await loadCustomerAddresses();

        listenToCustomerOrders();

    } catch (error) {
        console.error("Profile initialization error:", error);

        addressesLoading.hidden = true;

        showError(
            error.message || "Unable to load your profile."
        );
    }
}


/* ==========================================
   RETRY
========================================== */

retryButton.addEventListener("click", () => {
    if (currentUser) {
        listenToCustomerOrders();
    }
});


/* ==========================================
   ORDER CARD EVENTS
========================================== */

ordersListElement.addEventListener("click", event => {
    const button = event.target.closest("[data-order-id]");

    if (!button) return;

    openOrderDetails(button.dataset.orderId);
});


/* ==========================================
   MODAL EVENTS
========================================== */

closeOrderModalButton.addEventListener(
    "click",
    closeOrderDetails
);

orderModal.addEventListener("click", event => {
    if (event.target.hasAttribute("data-close-modal")) {
        closeOrderDetails();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !addressModal.hidden) {
    closeAddressModal();
}
});


/* ==========================================
   LOGOUT
========================================== */

if (logoutButton) {

    logoutButton.addEventListener("click", async () => {

        logoutButton.disabled = true;

        try {

            if (unsubscribeOrders) {
                unsubscribeOrders();
                unsubscribeOrders = null;
            }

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
   ADDRESS EVENT LISTENERS
========================================== */

addAddressButton.addEventListener("click", () => {
    openAddressModal();
});

addFirstAddressButton.addEventListener("click", () => {
    openAddressModal();
});

closeAddressModalButton.addEventListener(
    "click",
    closeAddressModal
);

cancelAddressButton.addEventListener(
    "click",
    closeAddressModal
);

addressModal.addEventListener("click", event => {
    if (event.target.hasAttribute("data-close-address-modal")) {
        closeAddressModal();
    }
});

addressForm.addEventListener(
    "submit",
    saveCustomerAddress
);

addressesList.addEventListener("click", event => {
    const editButton = event.target.closest("[data-edit-address]");
    const defaultButton = event.target.closest("[data-default-address]");
    const deleteButton = event.target.closest("[data-delete-address]");

    if (editButton) {
        const address = savedAddresses.find(
            item => item.id === editButton.dataset.editAddress
        );

        if (address) openAddressModal(address);
        return;
    }

    if (defaultButton) {
        setDefaultAddress(defaultButton.dataset.defaultAddress);
        return;
    }

    if (deleteButton) {
        deleteCustomerAddress(deleteButton.dataset.deleteAddress);
    }
});

/* ==========================================
   AUTHENTICATION OBSERVER
========================================== */

observeAuthState(async user => {
    if (!user) {
        window.location.replace("login.html");
        return;
    }

    await initializeProfile(user);
});


/* ==========================================
   PAGE INITIALIZATION
========================================== */

document.getElementById("currentYear").textContent =
    new Date().getFullYear();

if (window.lucide) {
    window.lucide.createIcons();
}

console.log("ANEKYA Customer Profile initialized.");

