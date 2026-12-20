/* =====================================================
   ANEKYA - CUSTOMER CHECKOUT
   Firebase Spark-compatible order placement
===================================================== */

import { db } from "./firebase-config.js";
import { observeAuthState } from "./auth.js";

import {
    doc,
    getDoc,
    getDocs,
    collection,
    writeBatch,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


/* ==========================================
   DOM ELEMENTS
========================================== */

const loadingElement = document.getElementById("checkoutLoading");
const contentElement = document.getElementById("checkoutContent");
const errorElement = document.getElementById("checkoutError");

const addressList = document.getElementById("addressList");

const codOption = document.getElementById("codOption");
const upiOption = document.getElementById("upiOption");
const paymentUnavailable = document.getElementById("paymentUnavailable");
const upiInstructions = document.getElementById("upiInstructions");

const checkoutItems = document.getElementById("checkoutItems");

const quantityElement = document.getElementById("checkoutQuantity");
const subtotalElement = document.getElementById("checkoutSubtotal");
const codChargeElement = document.getElementById("checkoutCodCharge");
const totalElement = document.getElementById("checkoutTotal");

const placeOrderButton = document.getElementById("placeOrderButton");
const checkoutStatus = document.getElementById("checkoutStatus");


/* ==========================================
   APPLICATION STATE
========================================== */

let currentUser = null;
let savedAddresses = [];
let cartItems = [];
let products = [];
let paymentSettings = null;

let selectedAddressId = null;
let selectedPaymentMethod = null;
let orderBeingPlaced = false;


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


function showError(message) {
    errorElement.textContent = message;
    errorElement.hidden = false;
}


function hideError() {
    errorElement.textContent = "";
    errorElement.hidden = true;
}


function getProduct(productId) {
    return products.find(product => product.id === productId);
}


function getPrice(product) {
    return Number(product?.sellingPrice) || 0;
}


function getStock(product) {
    return Math.max(0, Number(product?.stock) || 0);
}


function getQuantity() {
    return cartItems.reduce(
        (total, item) => total + Number(item.quantity || 0),
        0
    );
}


function getSubtotal() {
    return cartItems.reduce((total, item) => {
        const product = getProduct(item.productId);

        if (!product || product.active !== true) {
            return total;
        }

        return total + getPrice(product) * Number(item.quantity);
    }, 0);
}


function getSelectedAddress() {
    return savedAddresses.find(
        address => address.id === selectedAddressId
    );
}


function getCODCharge() {
    if (selectedPaymentMethod !== "COD") return 0;

    return Math.max(
        0,
        Number(paymentSettings?.codExtraCharge) || 0
    );
}

function updatePlaceOrderButton() {
    const hasAddress = Boolean(getSelectedAddress());
    const hasPayment = ["COD", "UPI"].includes(selectedPaymentMethod);
    const hasItems = cartItems.length > 0;

    const canPlaceOrder =
        hasAddress &&
        hasPayment &&
        hasItems &&
        !orderBeingPlaced;

    placeOrderButton.disabled = !canPlaceOrder;
    placeOrderButton.removeAttribute("aria-disabled");

    checkoutStatus.textContent = canPlaceOrder
        ? "Review your details and place your order."
        : "Please select a delivery address and payment method.";
}

/* ==========================================
   CUSTOMER VERIFICATION
========================================== */

async function verifyCustomer(user) {
    const reference = doc(db, "users", user.uid);
    const snapshot = await getDoc(reference);

    if (!snapshot.exists() ||
        snapshot.data().profileCompleted !== true) {

        window.location.replace("login.html");
        return false;
    }

    return true;
}


/* ==========================================
   LOAD SAVED ADDRESSES
========================================== */

async function loadAddresses() {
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

    if (savedAddresses.length === 0) {
        throw new Error(
            "No delivery address was found. Please add an address in My Profile."
        );
    }

    selectedAddressId =
        savedAddresses.find(address => address.isDefault)?.id ||
        savedAddresses[0].id;

    renderAddresses();
}


function renderAddresses() {
    addressList.innerHTML = savedAddresses.map(address => {
        const fullAddress = [
            address.addressLine1,
            address.addressLine2,
            address.city,
            address.state,
            address.pincode
        ].filter(Boolean).join(", ");

        return `
            <label class="address-option">
                <input
                    type="radio"
                    name="deliveryAddress"
                    value="${escapeHTML(address.id)}"
                    ${address.id === selectedAddressId ? "checked" : ""}
                >

                <span class="address-copy">
                    <strong>${escapeHTML(address.fullName || "Customer")}</strong>
                    ${escapeHTML(fullAddress)}
                    <br>
                    Phone: ${escapeHTML(address.phone || "")}
                    <br>
                    WhatsApp: ${escapeHTML(address.whatsapp || "")}
                    ${address.isDefault
                        ? '<span class="address-default">DEFAULT ADDRESS</span>'
                        : ""}
                </span>
            </label>
        `;
    }).join("");

    addressList.querySelectorAll(
        'input[name="deliveryAddress"]'
    ).forEach(input => {
        input.addEventListener("change", () => {
            selectedAddressId = input.value;
            updatePlaceOrderButton();
        });
    });
}


/* ==========================================
   LOAD CART
========================================== */

async function loadCart() {
    const reference = doc(db, "carts", currentUser.uid);
    const snapshot = await getDoc(reference);

    if (!snapshot.exists()) {
        throw new Error(
            "Your shopping cart is empty. Please add products before checkout."
        );
    }

    const items = snapshot.data().items;
    cartItems = Array.isArray(items) ? items : [];

    if (cartItems.length === 0) {
        throw new Error(
            "Your shopping cart is empty. Please add products before checkout."
        );
    }
}


/* ==========================================
   LOAD AND VALIDATE PRODUCTS
========================================== */

async function loadProducts() {
    const snapshot = await getDocs(collection(db, "products"));

    products = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
    }));

    for (const item of cartItems) {
        const product = getProduct(item.productId);

        if (!product || product.active !== true) {
            throw new Error(
                `${item.name || "A product"} is no longer available. Please update your cart.`
            );
        }

        const quantity = Number(item.quantity);

        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error(
                "An invalid product quantity was found. Please update your cart."
            );
        }

        if (quantity > getStock(product)) {
            throw new Error(
                `Only ${getStock(product)} ${getStock(product) === 1 ? "piece is" : "pieces are"} available for ${product.name}. Please update your cart.`
            );
        }

        if (getPrice(product) <= 0) {
            throw new Error(
                `The price for ${product.name} is invalid. Please contact ANEKYA.`
            );
        }
    }
}


/* ==========================================
   LOAD PAYMENT SETTINGS
========================================== */

async function loadPaymentSettings() {
    const reference = doc(db, "payment_settings", "upi");
    const snapshot = await getDoc(reference);

    if (!snapshot.exists()) {
        throw new Error(
            "Payment settings could not be loaded. Please contact ANEKYA."
        );
    }

    paymentSettings = snapshot.data();
    renderPaymentOptions();
}


function renderPaymentOptions() {
    const codEnabled = paymentSettings.codEnabled === true;

    const upiEnabled =
        paymentSettings.upiEnabled === true &&
        typeof paymentSettings.upiId === "string" &&
        paymentSettings.upiId.trim().length > 0;

    codOption.hidden = !codEnabled;
    upiOption.hidden = !upiEnabled;

    paymentUnavailable.hidden = codEnabled || upiEnabled;

    if (codEnabled) {
        selectedPaymentMethod = "COD";
    } else if (upiEnabled) {
        selectedPaymentMethod = "UPI";
    } else {
        selectedPaymentMethod = null;
    }

    document.querySelectorAll(
    'input[name="paymentMethod"]'
).forEach(input => {
    input.checked = input.value === selectedPaymentMethod;

    input.addEventListener("change", () => {
        selectedPaymentMethod = input.value;

        renderUPIDetails();
        renderSummary();
        updatePlaceOrderButton();
    });
});

renderUPIDetails();
}


function renderUPIDetails() {
    const isUPI = selectedPaymentMethod === "UPI";

    upiInstructions.hidden = !isUPI;

    if (!isUPI) return;

    document.getElementById("upiPayeeName").textContent =
        paymentSettings.payeeName || "ANEKYA";

    document.getElementById("upiIdDisplay").textContent =
        paymentSettings.upiId || "";
}


/* ==========================================
   RENDER ORDER ITEMS
========================================== */

function renderItems() {
    checkoutItems.innerHTML = cartItems.map(item => {
        const product = getProduct(item.productId);

        return `
            <article class="checkout-product">
                <img
                    src="${escapeHTML(product.imageUrl || "https://placehold.co/200x200/F9EBDD/641D25?text=ANEKYA")}"
                    alt="${escapeHTML(product.name)}"
                    onerror="this.onerror=null;this.src='https://placehold.co/200x200/F9EBDD/641D25?text=ANEKYA'"
                >

                <div>
                    <h3>${escapeHTML(product.name)}</h3>
                    <p>Quantity: ${Number(item.quantity)}</p>
                </div>

                <strong class="checkout-product-price">
                    ${formatCurrency(
                        getPrice(product) * Number(item.quantity)
                    )}
                </strong>
            </article>
        `;
    }).join("");
}


/* ==========================================
   ORDER SUMMARY
========================================== */

function renderSummary() {
    const subtotal = getSubtotal();
    const codCharge = getCODCharge();
    const total = subtotal + codCharge;

    quantityElement.textContent = getQuantity();
    subtotalElement.textContent = formatCurrency(subtotal);
    codChargeElement.textContent = formatCurrency(codCharge);
    totalElement.textContent = formatCurrency(total);
}


/* ==========================================
   BUILD ORDER ITEM SNAPSHOTS
========================================== */

function buildOrderItems() {
    return cartItems.map(item => {
        const product = getProduct(item.productId);

        return {
            productId: product.id,
            name: product.name,
            description: product.description || "",
            imageUrl: product.imageUrl || "",
            categoryId: product.categoryId || "",
            categoryName: product.categoryName || "",
            marketPrice: Number(product.marketPrice) || 0,
            sellingPrice: getPrice(product),
            quantity: Number(item.quantity),
            lineTotal: getPrice(product) * Number(item.quantity)
        };
    });
}


/* ==========================================
   PLACE ORDER
========================================== */

async function placeOrder() {
    if (orderBeingPlaced) return;

if (!getSelectedAddress()) {
    showError("Please select a delivery address.");
    return;
}

if (!["COD", "UPI"].includes(selectedPaymentMethod)) {
    showError("Please select a valid payment method.");
    return;
}

if (cartItems.length === 0) {
    showError("Your cart is empty.");
    return;
}

    hideError();

    const address = getSelectedAddress();

    if (!address) {
        showError("Please select a delivery address.");
        return;
    }

    if (!selectedPaymentMethod) {
        showError("Please select an available payment method.");
        return;
    }

    orderBeingPlaced = true;
    placeOrderButton.disabled = true;
    placeOrderButton.textContent = "Placing Order...";

    try {
        // Re-read the cart and product records immediately
        // before creating the order.
        await loadCart();
        await loadProducts();

        const latestAddressSnapshot = await getDoc(
            doc(
                db,
                "users",
                currentUser.uid,
                "addresses",
                selectedAddressId
            )
        );

        if (!latestAddressSnapshot.exists()) {
            throw new Error(
                "Your selected delivery address could not be found. Please select another address."
            );
        }

        const latestAddress = latestAddressSnapshot.data();

        const paymentMethod = selectedPaymentMethod;
        const subtotal = getSubtotal();
        const codCharge = getCODCharge();
        const totalAmount = subtotal + codCharge;

        if (subtotal <= 0 || totalAmount <= 0) {
            throw new Error("The order total is invalid.");
        }

        const orderItems = buildOrderItems();

        const orderReference = doc(collection(db, "orders"));
        const cartReference = doc(db, "carts", currentUser.uid);

        const orderNumber =
            `ANE-${Date.now().toString().slice(-10)}`;

        const orderData = {
            orderNumber,
            customerId: currentUser.uid,
            customerEmail: currentUser.email || "",
            customerName: latestAddress.fullName || "",
            customerPhone: latestAddress.phone || "",
            customerWhatsApp: latestAddress.whatsapp || "",

            deliveryAddress: {
                fullName: latestAddress.fullName || "",
                phone: latestAddress.phone || "",
                whatsapp: latestAddress.whatsapp || "",
                addressLine1: latestAddress.addressLine1 || "",
                addressLine2: latestAddress.addressLine2 || "",
                city: latestAddress.city || "",
                state: latestAddress.state || "",
                pincode: latestAddress.pincode || "",
                googleMapsLink: latestAddress.googleMapsLink || ""
            },

            addressId: selectedAddressId,
            items: orderItems,
            itemCount: getQuantity(),

            subtotal,
            deliveryCharge: 0,
            codCharge,
            totalAmount,

            paymentMethod,
            paymentStatus:
                paymentMethod === "UPI" ? "Pending" : "Unpaid",

            status: "Order placed",

            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        };

        // Order creation and cart clearing are one atomic
        // Firestore batch: both succeed, or neither succeeds.
        const batch = writeBatch(db);

        batch.set(orderReference, orderData);

        batch.set(cartReference, {
            items: [],
            updatedAt: serverTimestamp()
        }, { merge: true });

        await batch.commit();

        checkoutStatus.textContent =
            "Your order has been placed successfully.";

        window.location.replace(
            `order-confirmation.html?order=${encodeURIComponent(orderReference.id)}`
        );

    } catch (error) {
        console.error("Order placement error:", error);

        showError(
            error.message ||
            "We couldn't place your order. Please try again."
        );

        checkoutStatus.textContent =
            "Your order was not confirmed. Please review the details and try again.";

        orderBeingPlaced = false;
        placeOrderButton.disabled = false;
        placeOrderButton.innerHTML =
            'Place Order <i data-lucide="arrow-right"></i>';

        if (window.lucide) {
            window.lucide.createIcons();
        }
    }
}


/* ==========================================
   INITIALIZE CHECKOUT
========================================== */

async function initializeCheckout(user) {
    currentUser = user;

    loadingElement.hidden = false;
    contentElement.hidden = true;
    placeOrderButton.disabled = true;

    hideError();

    try {
        const profileIsValid = await verifyCustomer(user);

        if (!profileIsValid) return;

        await Promise.all([
            loadAddresses(),
            loadCart(),
            loadPaymentSettings()
        ]);

        await loadProducts();

        renderAddresses();
        renderItems();
        renderSummary();

        contentElement.hidden = false;
        loadingElement.hidden = true;

        updatePlaceOrderButton();

console.log("CHECKOUT DEBUG:", {
    user: currentUser?.uid,
    addresses: savedAddresses.length,
    selectedAddressId,
    cartItems: cartItems.length,
    selectedPaymentMethod,
    paymentSettings,
    buttonDisabled: placeOrderButton.disabled
});

        if (window.lucide) {
            window.lucide.createIcons();
        }

    } catch (error) {
        console.error("Checkout initialization error:", error);

        loadingElement.hidden = true;
        contentElement.hidden = true;

        showError(
            error.message ||
            "Unable to load checkout. Please try again."
        );
    }
}


/* ==========================================
   EVENT LISTENERS
========================================== */

placeOrderButton.addEventListener("click", placeOrder);


/* ==========================================
   AUTHENTICATION
========================================== */

observeAuthState(async user => {
    if (!user) {
        window.location.replace("login.html");
        return;
    }

    await initializeCheckout(user);
});


console.log("ANEKYA checkout initialized.");