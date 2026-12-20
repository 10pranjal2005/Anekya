
/* =====================================================
   ANEKYA - CUSTOMER SHOPPING CART
===================================================== */

import { db } from "./firebase-config.js";

import { observeAuthState } from "./auth.js";

import {
    collection,
    doc,
    onSnapshot,
    getDoc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


/* ==========================================
   DOM ELEMENTS
========================================== */

const cartItemsElement = document.getElementById("cartItems");
const cartLayout = document.getElementById("cartLayout");
const emptyState = document.getElementById("cartEmptyState");

const cartItemCount = document.getElementById("cartItemCount");
const summaryItemCount = document.getElementById("summaryItemCount");

const cartSubtotal = document.getElementById("cartSubtotal");
const cartTotal = document.getElementById("cartTotal");

const headerCartCount = document.getElementById("headerCartCount");

const clearCartButton = document.getElementById("clearCartButton");
const checkoutButton = document.getElementById("checkoutButton");

const cartError = document.getElementById("cartError");
const cartToast = document.getElementById("cartToast");


/* ==========================================
   APPLICATION STATE
========================================== */

let currentUser = null;

let cartItems = [];
let products = [];

let unsubscribeCart = null;
let unsubscribeProducts = null;

let isUpdating = false;
let cartReady = false;
let toastTimeout = null;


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

    return String(value ?? "").replace(/[&<>"']/g, character => {

        const entities = {

            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"

        };

        return entities[character];

    });

}


function getProduct(productId) {

    return products.find(product => product.id === productId);

}


function getAvailableStock(product) {

    return Math.max(0, Number(product?.stock) || 0);

}


function getCurrentPrice(product) {

    return Number(product?.sellingPrice) || 0;

}


function showToast(message) {

    cartToast.textContent = message;

    cartToast.hidden = false;

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {

        cartToast.hidden = true;

    }, 3000);

}


function showError(message) {

    cartError.textContent = message;

    cartError.hidden = false;

}


function hideError() {

    cartError.textContent = "";

    cartError.hidden = true;

}


/* ==========================================
   PROFILE ACCESS VERIFICATION
========================================== */

async function verifyCustomerProfile(user) {

    const profileReference = doc(
        db,
        "users",
        user.uid
    );

    const profileSnapshot = await getDoc(profileReference);

    if (!profileSnapshot.exists()) {

        window.location.replace("login.html");

        return false;

    }

    if (profileSnapshot.data().profileCompleted !== true) {

        window.location.replace("login.html");

        return false;

    }

    return true;

}


/* ==========================================
   CART CALCULATIONS
========================================== */

function getTotalQuantity() {

    return cartItems.reduce((total, item) => {

        return total + (Number(item.quantity) || 0);

    }, 0);

}


function getSubtotal() {

    return cartItems.reduce((total, item) => {

        const product = getProduct(item.productId);

        if (!product || product.active !== true) {
            return total;
        }

        return total +
            getCurrentPrice(product) *
            (Number(item.quantity) || 0);

    }, 0);

}


/* ==========================================
   CART COUNT
========================================== */

function updateHeaderCount() {

    const count = getTotalQuantity();

    headerCartCount.textContent = count;

    headerCartCount.hidden = count === 0;

}


/* ==========================================
   IMAGE FALLBACK
========================================== */

function imageFallback(image) {

    image.onerror = null;

    image.src =
        "https://placehold.co/500x550/F9EBDD/641D25?text=ANEKYA";

}

window.imageFallback = imageFallback;


/* ==========================================
   CART DISPLAY
========================================== */

function renderCart() {

    if (!cartReady) return;

    hideError();

    const totalQuantity = getTotalQuantity();

    cartItemCount.textContent =
        `${totalQuantity} ${totalQuantity === 1 ? "Item" : "Items"}`;

    summaryItemCount.textContent = totalQuantity;

    headerCartCount.textContent = totalQuantity;

    headerCartCount.hidden = totalQuantity === 0;


    if (cartItems.length === 0) {

        cartLayout.hidden = true;

        emptyState.hidden = false;

        clearCartButton.hidden = true;

        cartSubtotal.textContent = formatCurrency(0);

        cartTotal.textContent = formatCurrency(0);

        checkoutButton.disabled = true;

        if (window.lucide) {
            window.lucide.createIcons();
        }

        return;

    }


    cartLayout.hidden = false;

    emptyState.hidden = true;

    clearCartButton.hidden = false;


    const subtotal = getSubtotal();

    cartSubtotal.textContent = formatCurrency(subtotal);

    cartTotal.textContent = formatCurrency(subtotal);


    cartItemsElement.innerHTML = cartItems.map(item => {

        const product = getProduct(item.productId);

        const quantity = Number(item.quantity) || 1;

        const productExists = Boolean(product);

        const active = productExists && product.active === true;

        const stock = productExists
            ? getAvailableStock(product)
            : 0;

        const currentPrice = productExists
            ? getCurrentPrice(product)
            : Number(item.price) || 0;

        const available = active && stock > 0;

        const productName =
            product?.name || item.name || "Unavailable Product";

        const imageURL =
            product?.imageUrl || item.imageUrl ||
            "https://placehold.co/500x550/F9EBDD/641D25?text=ANEKYA";

        const categoryName =
            product?.categoryName || "ANEKYA Collection";

        const description =
            product?.description || "A thoughtfully selected ANEKYA design.";

        const quantityExceedsStock =
            available && quantity > stock;

        const unavailableMessage = !productExists
            ? "This product is no longer available."
            : !active
            ? "This product is currently inactive."
            : stock <= 0
            ? "Currently out of stock."
            : quantityExceedsStock
            ? `Only ${stock} ${stock === 1 ? "piece is" : "pieces are"} currently available.`
            : `${stock} ${stock === 1 ? "piece" : "pieces"} available`;

        return `

            <article class="cart-item">

                <div class="cart-item-image-wrapper">

                    <img
                        class="cart-item-image"
                        src="${escapeHTML(imageURL)}"
                        alt="${escapeHTML(productName)}"
                        loading="lazy"
                        onerror="imageFallback(this)"
                    >

                </div>


                <div class="cart-item-details">

                    <span class="cart-item-category">
                        ${escapeHTML(categoryName)}
                    </span>

                    <h3 class="cart-item-name">
                        ${escapeHTML(productName)}
                    </h3>

                    <p class="cart-item-description">
                        ${escapeHTML(description)}
                    </p>

                    <p class="cart-item-unit-price">
                        ${formatCurrency(currentPrice)}
                    </p>

                    <p class="cart-item-stock ${available && !quantityExceedsStock ? "" : "unavailable"}">
                        ${escapeHTML(unavailableMessage)}
                    </p>

                </div>


                <div class="cart-item-actions">

                    <strong class="cart-item-total">
                        ${formatCurrency(currentPrice * quantity)}
                    </strong>


                    <div class="cart-item-controls">

                        <button
                            type="button"
                            class="cart-quantity-button"
                            data-action="decrease"
                            data-product-id="${escapeHTML(item.productId)}"
                            aria-label="Decrease quantity"
                            ${quantity <= 1 || isUpdating ? "disabled" : ""}>

                            <i data-lucide="minus" aria-hidden="true"></i>

                        </button>


                        <span class="cart-quantity-value">
                            ${quantity}
                        </span>


                        <button
                            type="button"
                            class="cart-quantity-button"
                            data-action="increase"
                            data-product-id="${escapeHTML(item.productId)}"
                            aria-label="Increase quantity"
                            ${!available || quantity >= stock || isUpdating ? "disabled" : ""}>

                            <i data-lucide="plus" aria-hidden="true"></i>

                        </button>

                    </div>


                    <button
                        type="button"
                        class="cart-remove-button"
                        data-action="remove"
                        data-product-id="${escapeHTML(item.productId)}"
                        ${isUpdating ? "disabled" : ""}>

                        <i data-lucide="trash-2" aria-hidden="true"></i>

                        Remove

                    </button>

                </div>

            </article>

        `;

    }).join("");


    const hasUnavailableItems = cartItems.some(item => {

        const product = getProduct(item.productId);

        return !product ||
            product.active !== true ||
            getAvailableStock(product) < Number(item.quantity);

    });

    checkoutButton.disabled = hasUnavailableItems || isUpdating;

    if (hasUnavailableItems) {

        checkoutButton.title =
            "Please resolve unavailable products or quantities before checkout.";

    } else {

        checkoutButton.title =
            "Continue to checkout (coming in the next step).";

    }


    if (window.lucide) {
        window.lucide.createIcons();
    }

}


/* ==========================================
   SAVE CART TO FIRESTORE
========================================== */

async function saveCart(updatedItems) {

    if (!currentUser) {
        throw new Error("Your session has expired.");
    }

    const cartReference = doc(
        db,
        "carts",
        currentUser.uid
    );

    await setDoc(cartReference, {

        items: updatedItems,

        updatedAt: serverTimestamp()

    }, { merge: true });

}


/* ==========================================
   UPDATE QUANTITY
========================================== */

async function updateQuantity(productId, change) {

    if (isUpdating) return;

    const item = cartItems.find(
        entry => entry.productId === productId
    );

    if (!item) return;

    const product = getProduct(productId);

    if (!product || product.active !== true) {

        showToast("This product is currently unavailable.");

        return;

    }

    const currentQuantity = Number(item.quantity) || 1;

    const newQuantity = currentQuantity + change;

    const stock = getAvailableStock(product);

    if (newQuantity < 1) return;

    if (newQuantity > stock) {

        showToast(
            `Only ${stock} ${stock === 1 ? "piece is" : "pieces are"} available right now.`
        );

        return;

    }


    isUpdating = true;

    renderCart();

    try {

        const updatedItems = cartItems.map(entry => {

            if (entry.productId !== productId) {
                return entry;
            }

            return {

                ...entry,

                quantity: newQuantity,

                price: getCurrentPrice(product),

                name: product.name,

                imageUrl: product.imageUrl || ""

            };

        });

        await saveCart(updatedItems);

        cartItems = updatedItems;

        showToast("Cart quantity updated.");

    } catch (error) {

        console.error("Cart quantity update error:", error);

        showError("We couldn't update your cart. Please try again.");

    } finally {

        isUpdating = false;

        renderCart();

    }

}


/* ==========================================
   REMOVE ITEM
========================================== */

async function removeItem(productId) {

    if (isUpdating) return;

    isUpdating = true;

    renderCart();

    try {

        const updatedItems = cartItems.filter(

            item => item.productId !== productId

        );

        await saveCart(updatedItems);

        cartItems = updatedItems;

        showToast("Product removed from your cart.");

    } catch (error) {

        console.error("Remove cart item error:", error);

        showError("We couldn't remove this product. Please try again.");

    } finally {

        isUpdating = false;

        renderCart();

    }

}


/* ==========================================
   CLEAR CART
========================================== */

async function clearCart() {

    if (isUpdating || cartItems.length === 0) return;

    const confirmed = window.confirm(
        "Are you sure you want to remove all products from your cart?"
    );

    if (!confirmed) return;

    isUpdating = true;

    renderCart();

    try {

        await saveCart([]);

        cartItems = [];

        showToast("Your shopping cart has been cleared.");

    } catch (error) {

        console.error("Clear cart error:", error);

        showError("We couldn't clear your cart. Please try again.");

    } finally {

        isUpdating = false;

        renderCart();

    }

}


/* ==========================================
   CART EVENT HANDLING
========================================== */

cartItemsElement.addEventListener("click", event => {

    const button = event.target.closest("[data-action]");

    if (!button || button.disabled) return;

    const action = button.dataset.action;

    const productId = button.dataset.productId;

    if (action === "increase") {

        updateQuantity(productId, 1);

    } else if (action === "decrease") {

        updateQuantity(productId, -1);

    } else if (action === "remove") {

        removeItem(productId);

    }

});


clearCartButton.addEventListener("click", clearCart);


checkoutButton.addEventListener("click", () => {

    if (checkoutButton.disabled) return;

    window.location.href = "checkout.html";

});


/* ==========================================
   REAL-TIME FIRESTORE LISTENERS
========================================== */

function startCartListeners() {

    const cartReference = doc(
        db,
        "carts",
        currentUser.uid
    );


    unsubscribeCart = onSnapshot(

        cartReference,

        snapshot => {

            cartItems = snapshot.exists()
                ? (Array.isArray(snapshot.data().items)
                    ? snapshot.data().items
                    : [])
                : [];

            cartReady = true;

            renderCart();

        },

        error => {

            console.error("Cart listener error:", error);

            showError(
                "Unable to load your shopping cart. Please refresh the page."
            );

        }

    );


    unsubscribeProducts = onSnapshot(

        collection(db, "products"),

        snapshot => {

            products = snapshot.docs.map(item => ({

                id: item.id,

                ...item.data()

            }));

            renderCart();

        },

        error => {

            console.error("Product listener error:", error);

            showError(
                "We couldn't verify current product prices and stock."
            );

        }

    );

}


/* ==========================================
   CLEANUP
========================================== */

function stopCartListeners() {

    if (unsubscribeCart) {

        unsubscribeCart();

        unsubscribeCart = null;

    }

    if (unsubscribeProducts) {

        unsubscribeProducts();

        unsubscribeProducts = null;

    }

}

window.addEventListener("beforeunload", stopCartListeners);


/* ==========================================
   AUTHENTICATION INITIALIZATION
========================================== */

observeAuthState(async user => {

    if (!user) {

        stopCartListeners();

        window.location.replace("login.html");

        return;

    }

    currentUser = user;

    try {

        const profileIsComplete =
            await verifyCustomerProfile(user);

        if (!profileIsComplete) return;

        startCartListeners();

    } catch (error) {

        console.error("Cart initialization error:", error);

        showError(
            "We couldn't verify your account. Please refresh or sign in again."
        );

    }

});


console.log("ANEKYA customer cart initialized.");
