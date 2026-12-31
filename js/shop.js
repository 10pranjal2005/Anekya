
/* =====================================================
   ANEKYA - LIVE CUSTOMER STOREFRONT
===================================================== */

import { auth, db } from "./firebase-config.js";

import { observeAuthState } from "./auth.js";

import {
    collection,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


/* ==========================================
   DOM ELEMENTS
========================================== */

const productGrid = document.getElementById("productGrid");
const categoryList = document.getElementById("categoryList");
const dynamicCategoryCards = document.getElementById("dynamicCategoryCards");
const collectionGrid = document.getElementById("collectionGrid");

const productSearch = document.getElementById("productSearch");
const categoryFilter = document.getElementById("categoryFilter");
const sortProducts = document.getElementById("sortProducts");

const productResultCount =
    document.getElementById("productResultCount");

const shopEmptyState =
    document.getElementById("shopEmptyState");

const catalogueTitle =
    document.getElementById("catalogueTitle");

const catalogueDescription =
    document.getElementById("catalogueDescription");

const shopToast = document.getElementById("shopToast");

const cartCount = document.getElementById("cartCount");
// PRODUCT IMAGE ZOOM
const productZoomDialog = document.getElementById("productZoomDialog");
const productZoomImage = document.getElementById("productZoomImage");
const productZoomViewport = document.getElementById("productZoomViewport");
const productZoomTitle = document.getElementById("productZoomTitle");
const productZoomHint = document.getElementById("productZoomHint");
const closeProductZoom = document.getElementById("closeProductZoom");


/* ==========================================
   APPLICATION STATE
========================================== */

let currentUser = null;

let allProducts = [];
let allCategories = [];
let allCollections = [];

let selectedCategory = "all";
let selectedCollection = "all";

let unsubscribeProducts = null;
let unsubscribeCategories = null;
let unsubscribeCollections = null;

let cartItems = [];
let cartLoadComplete = false;

let toastTimeout = null;


/* ==========================================
   UTILITIES
========================================== */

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


function formatPrice(value) {

    return new Intl.NumberFormat("en-IN", {

        style: "currency",

        currency: "INR",

        maximumFractionDigits: 0

    }).format(Number(value) || 0);

}


function getProductPrice(product) {

    return Number(product.sellingPrice) || 0;

}


function getProductStock(product) {

    return Math.max(0, Number(product.stock) || 0);

}


function getActiveProducts() {

    return allProducts.filter(product =>

        product.active === true

    );

}


function getActiveCategories() {

    return allCategories

        .filter(category => category.active === true)

        .sort((a, b) =>

            (Number(a.displayOrder) || 0) -
            (Number(b.displayOrder) || 0)

        );

}


function getActiveCollections() {

    return allCollections

        .filter(item => item.active === true)

        .sort((a, b) =>

            (Number(a.displayOrder) || 0) -
            (Number(b.displayOrder) || 0)

        );

}


function showToast(message) {

    shopToast.textContent = message;

    shopToast.hidden = false;

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {

        shopToast.hidden = true;

    }, 3000);

}


/* ==========================================
   AUTHENTICATION AND PROFILE GATE
========================================== */

function showAccessMessage(message) {

    document.body.innerHTML = `
        <main class="shop-access-message">
            <div>
                <h1>ANEKYA</h1>
                <p>${escapeHTML(message)}</p>
                <a href="login.html">Continue to Sign In</a>
            </div>
        </main>
    `;

}


async function verifyCustomerAccess(user) {

    if (!user) {

        window.location.replace("login.html");

        return false;

    }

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

    const profile = profileSnapshot.data();

    if (profile.profileCompleted !== true) {

        window.location.replace("login.html");

        return false;

    }

    return true;

}


/* ==========================================
   LOAD CUSTOMER CART
========================================== */

async function loadCart() {

    if (!currentUser) return;

    try {

        const cartReference = doc(
            db,
            "carts",
            currentUser.uid
        );

        const cartSnapshot = await getDoc(cartReference);

        if (cartSnapshot.exists()) {

            const data = cartSnapshot.data();

            cartItems = Array.isArray(data.items)
                ? data.items
                : [];

        } else {

            cartItems = [];

        }

        cartLoadComplete = true;

        updateCartCount();

    } catch (error) {

        console.error("Cart loading error:", error);

        cartItems = [];

        cartLoadComplete = false;

    }

}


function updateCartCount() {

    const totalQuantity = cartItems.reduce(
        (total, item) => total + (Number(item.quantity) || 0),
        0
    );

    cartCount.textContent = totalQuantity;

    cartCount.hidden = totalQuantity === 0;

}


/* ==========================================
   ADD TO CART
========================================== */

async function addToCart(productId) {

    if (!currentUser) {

        window.location.href = "login.html";

        return;

    }

    if (!cartLoadComplete) {

        showToast("Your cart is still loading. Please try again.");

        return;

    }

    const product = allProducts.find(
        item => item.id === productId
    );

    if (!product || product.active !== true) {

        showToast("This product is currently unavailable.");

        return;

    }

    const availableStock = getProductStock(product);

    if (availableStock <= 0) {

        showToast("Sorry, this product is out of stock.");

        return;

    }

    const existingItem = cartItems.find(
        item => item.productId === productId
    );

    const existingQuantity =
        Number(existingItem?.quantity) || 0;

    if (existingQuantity + 1 > availableStock) {

        showToast(
            `Only ${availableStock} ${availableStock === 1 ? "piece is" : "pieces are"} available right now.`
        );

        return;

    }

    try {

        let updatedItems;

        if (existingItem) {

            updatedItems = cartItems.map(item => {

                if (item.productId === productId) {

                    return {
                        ...item,
                        quantity: existingQuantity + 1,
                        price: getProductPrice(product)
                    };

                }

                return item;

            });

        } else {

            updatedItems = [

                ...cartItems,

                {

                    productId: product.id,

                    name: product.name,

                    imageUrl: product.imageUrl || "",

                    price: getProductPrice(product),

                    quantity: 1

                }

            ];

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


        cartItems = updatedItems;

        updateCartCount();

        showToast(`${product.name} added to your cart.`);

    } catch (error) {

        console.error("Add to cart error:", error);

        showToast("We couldn't update your cart. Please try again.");

    }

}


/* ==========================================
   PRODUCT IMAGE FALLBACK
========================================== */

function imageFallback(image) {

    image.onerror = null;

    image.src =
        "https://placehold.co/600x650/F9EBDD/641D25?text=ANEKYA";

}

window.imageFallback = imageFallback;

/* ==========================================
   PRODUCT IMAGE ZOOM
========================================== */

let productImageZoomed = false;

function openProductZoom(image) {

    if (!image || !image.src) return;

    productZoomImage.src = image.src;
    productZoomImage.alt = image.alt || "ANEKYA product preview";

    productZoomTitle.textContent =
        image.alt || "Product Preview";

    productZoomImage.style.transform = "scale(1)";
    productZoomImage.style.transformOrigin = "center center";

    productImageZoomed = false;

    productZoomHint.textContent =
        "Move your cursor over the image to explore the details.";

    if (!productZoomDialog.open) {
        productZoomDialog.showModal();
    }
}

function closeProductZoomModal() {

    productImageZoomed = false;

    productZoomImage.style.transform = "scale(1)";

    if (productZoomDialog.open) {
        productZoomDialog.close();
    }
}

function updateProductZoomPosition(event) {

    if (event.pointerType === "touch") return;

    const bounds = productZoomViewport.getBoundingClientRect();

    const x = ((event.clientX - bounds.left) / bounds.width) * 100;
    const y = ((event.clientY - bounds.top) / bounds.height) * 100;

    productZoomImage.style.transformOrigin =
        `${Math.max(0, Math.min(100, x))}% ${Math.max(0, Math.min(100, y))}%`;
}

productZoomViewport.addEventListener("pointermove", event => {

    if (event.pointerType === "touch") return;

    productZoomImage.style.transform = "scale(2.2)";

    updateProductZoomPosition(event);

});

productZoomViewport.addEventListener("pointerleave", () => {

    productZoomImage.style.transform = "scale(1)";
    productZoomImage.style.transformOrigin = "center center";

});

productZoomViewport.addEventListener("click", event => {

    if (event.pointerType === "touch") return;

    productZoomImage.style.transform =
        productZoomImage.style.transform === "scale(1)"
            ? "scale(2.2)"
            : "scale(1)";

});

productZoomViewport.addEventListener("pointerdown", event => {

    if (event.pointerType !== "touch") return;

    productImageZoomed = !productImageZoomed;

    productZoomImage.style.transform =
        productImageZoomed ? "scale(2.2)" : "scale(1)";

    if (productImageZoomed) {

        updateProductZoomPosition(event);

        productZoomHint.textContent =
            "Tap the image again to return to the full view.";

    } else {

        productZoomImage.style.transformOrigin = "center center";

        productZoomHint.textContent =
            "Tap the image to zoom in.";

    }

});

closeProductZoom.addEventListener("click", closeProductZoomModal);

productZoomDialog.addEventListener("click", event => {

    if (event.target === productZoomDialog) {
        closeProductZoomModal();
    }

});

productZoomDialog.addEventListener("close", () => {

    productZoomImage.removeAttribute("src");
    productZoomImage.style.transform = "scale(1)";
    productZoomImage.style.transformOrigin = "center center";

    productImageZoomed = false;

});

/* ==========================================
   RENDER PRODUCTS
========================================== */

function renderProducts() {

    const searchTerm =
        productSearch.value.trim().toLowerCase();

    let products = getActiveProducts();


    // Category filter

    if (selectedCategory !== "all") {

        products = products.filter(product =>

            product.categoryId === selectedCategory

        );

    }


    // Collection filter

    if (selectedCollection !== "all") {

        products = products.filter(product =>

            product.collectionId === selectedCollection

        );

    }


    // Search

    if (searchTerm) {

        products = products.filter(product => {

            const searchableText = [

                product.name,

                product.description,

                product.categoryName

            ].join(" ").toLowerCase();

            return searchableText.includes(searchTerm);

        });

    }


    // Sorting

    const sortValue = sortProducts.value;

    if (sortValue === "price-low") {

        products.sort((a, b) =>
            getProductPrice(a) - getProductPrice(b)
        );

    } else if (sortValue === "price-high") {

        products.sort((a, b) =>
            getProductPrice(b) - getProductPrice(a)
        );

    } else if (sortValue === "name") {

        products.sort((a, b) =>
            String(a.name || "").localeCompare(String(b.name || ""))
        );

    }


    productResultCount.textContent =
        `${products.length} ${products.length === 1 ? "product" : "products"} found`;


    if (products.length === 0) {

        productGrid.innerHTML = "";

        shopEmptyState.hidden = false;

        if (window.lucide) {
            window.lucide.createIcons();
        }

        return;

    }


    shopEmptyState.hidden = true;


    productGrid.innerHTML = products.map(product => {

        const stock = getProductStock(product);

        const available = stock > 0;

        const marketPrice = Number(product.marketPrice) || 0;

        const sellingPrice = getProductPrice(product);

        const discount = marketPrice > sellingPrice && marketPrice > 0
            ? Math.round(
                ((marketPrice - sellingPrice) / marketPrice) * 100
            )
            : 0;

        const categoryName =
            product.categoryName || "ANEKYA Collection";

        const imageURL = escapeHTML(
            product.imageUrl ||
            "https://placehold.co/600x650/F9EBDD/641D25?text=ANEKYA"
        );

        return `

            <article class="product-card">

                <div class="product-image-wrapper">

                    <img
                        class="product-image"
                        src="${imageURL}"
                        alt="${escapeHTML(product.name)}"
                        loading="lazy"
                        tabindex="0"
                        role="button"
                        aria-label="View larger image of ${escapeHTML(product.name)}"
                        onerror="imageFallback(this)"
                    >

                    ${
                        !available
                        ? `
                            <span class="product-badge out-of-stock">
                                Out of Stock
                            </span>
                        `
                        : discount > 0
                        ? `
                            <span class="product-badge">
                                ${discount}% OFF
                            </span>
                        `
                        : ""
                    }

                </div>


                <div class="product-card-content">

                    <span class="product-category">
                        ${escapeHTML(categoryName)}
                    </span>

                    <h3 class="product-name">
                        ${escapeHTML(product.name)}
                    </h3>

                    <p class="product-description">
                        ${escapeHTML(product.description || "Discover this beautiful ANEKYA design.")}
                    </p>


                    <div class="product-prices">

                        <span class="product-selling-price">
                            ${formatPrice(sellingPrice)}
                        </span>

                        ${
                            marketPrice > sellingPrice
                            ? `
                                <span class="product-market-price">
                                    ${formatPrice(marketPrice)}
                                </span>
                            `
                            : ""
                        }

                        ${
                            discount > 0
                            ? `
                                <span class="product-discount">
                                    ${discount}% OFF
                                </span>
                            `
                            : ""
                        }

                    </div>


                    <p class="product-stock ${available ? "" : "unavailable"}">

                        ${
                            available
                            ? `${stock} ${stock === 1 ? "piece" : "pieces"} available`
                            : "Currently unavailable"
                        }

                    </p>


                    <button
                        type="button"
                        class="add-cart-button"
                        data-product-id="${escapeHTML(product.id)}"
                        ${available ? "" : "disabled"}>

                        <i data-lucide="shopping-bag" aria-hidden="true"></i>

                        ${available ? "Add to Cart" : "Out of Stock"}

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
   RENDER CATEGORY CARDS
========================================== */

function renderCategories() {

    // Load active categories and explicitly respect
    // the numeric display order configured by admins.

    const categories = getActiveCategories().slice().sort((a, b) => {

        const orderA = Number(a.displayOrder);
        const orderB = Number(b.displayOrder);

        const validA = Number.isFinite(orderA) ? orderA : Infinity;
        const validB = Number.isFinite(orderB) ? orderB : Infinity;

        return validA - validB ||
            String(a.name || "").localeCompare(String(b.name || ""));

    });


    // Preserve the All Categories option in the product filter.

    const options = categories.map(category => `

        <option value="${escapeHTML(category.id)}">
            ${escapeHTML(category.name)}
        </option>

    `).join("");


    categoryFilter.innerHTML = `

        <option value="all">All Categories</option>

        ${options}

    `;


    // Generate the image cards managed by the Admin Dashboard.

    if (categories.length === 0) {

        dynamicCategoryCards.innerHTML = `
            <p class="shop-loading">
                More jewellery categories will be added soon.
            </p>
        `;

        return;

    }


    dynamicCategoryCards.innerHTML = categories.map(category => {

        const imageURL = escapeHTML(
            category.imageUrl ||
            `https://placehold.co/700x850/F3E3D4/641D25?text=${encodeURIComponent(category.name || "ANEKYA")}`
        );

        const isActive = selectedCategory === category.id;

        return `

            <button
                type="button"
                class="category-card ${isActive ? "active" : ""}"
                data-category-id="${escapeHTML(category.id)}"
                aria-label="Explore ${escapeHTML(category.name)}">

                <img
                    class="category-card-image"
                    src="${imageURL}"
                    alt=""
                    loading="lazy"
                    onerror="imageFallback(this)">

                <span class="category-card-overlay"></span>

                <span class="category-card-content">

                    <span class="category-card-eyebrow">
                        EXPLORE BY STYLE
                    </span>

                    <strong>${escapeHTML(category.name)}</strong>

                    <span class="category-card-link">
                        Explore Collection
                    </span>

                </span>

            </button>

        `;

    }).join("");

}



/* ==========================================
   RENDER EXCLUSIVE COLLECTIONS
========================================== */

function renderCollections() {

    const collections = getActiveCollections();

    if (collections.length === 0) {

        collectionGrid.innerHTML = `

            <p class="shop-loading">
                Exclusive collections will appear here soon.
            </p>

        `;

        return;

    }


    collectionGrid.innerHTML = collections.map(item => {

        const imageURL = escapeHTML(
            item.imageUrl ||
            "https://placehold.co/700x500/F3E3D4/641D25?text=ANEKYA"
        );

        return `

            <article
                class="collection-card"
                role="button"
                tabindex="0"
                data-collection-id="${escapeHTML(item.id)}"
                aria-label="Explore ${escapeHTML(item.name)}">

                <img
                    class="collection-card-image"
                    src="${imageURL}"
                    alt="${escapeHTML(item.name)}"
                    loading="lazy"
                    onerror="imageFallback(this)"
                >

                <div class="collection-card-overlay"></div>

                <div class="collection-card-content">

                    <span>EXCLUSIVE COLLECTION</span>

                    <h3>${escapeHTML(item.name)}</h3>

                    <p>
                        ${escapeHTML(item.description || "Discover our specially curated selection.")}
                    </p>

                </div>

                <span class="collection-card-arrow">
                    <i data-lucide="arrow-up-right" aria-hidden="true"></i>
                </span>

            </article>

        `;

    }).join("");


    if (window.lucide) {
        window.lucide.createIcons();
    }

}


/* ==========================================
   CATEGORY FILTER
========================================== */

function selectCategory(categoryId) {

    selectedCategory = categoryId;

    selectedCollection = "all";

    categoryFilter.value = categoryId;

    catalogueTitle.textContent =
        categoryId === "all"
        ? "Our Jewellery"
        : allCategories.find(item => item.id === categoryId)?.name || "Our Jewellery";

    catalogueDescription.textContent =
        categoryId === "all"
        ? "Explore our complete collection."
        : "Explore jewellery from this category.";

    document.querySelectorAll(".category-card").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.categoryId === categoryId
        );

    });

    renderProducts();
    // Automatically scroll to the product catalogue
requestAnimationFrame(() => {

    document.getElementById("shopCatalogue").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

});

}


/* ==========================================
   COLLECTION FILTER
========================================== */

function selectCollection(collectionId) {

    selectedCollection = collectionId;

    selectedCategory = "all";

    categoryFilter.value = "all";

    catalogueTitle.textContent =
        allCollections.find(item => item.id === collectionId)?.name ||
        "Our Jewellery";

    catalogueDescription.textContent =
        "Explore this specially curated collection.";

    document.querySelectorAll(".category-card").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.categoryId === "all"
        );

    });

    renderProducts();

    document.getElementById("shopCatalogue").scrollIntoView({
        behavior: "smooth"
    });

}


/* ==========================================
   FILTER RESET
========================================== */

function resetFilters() {

    selectedCategory = "all";

    selectedCollection = "all";

    productSearch.value = "";

    categoryFilter.value = "all";

    sortProducts.value = "default";

    catalogueTitle.textContent = "Our Jewellery";

    catalogueDescription.textContent =
        "Explore our complete collection.";

    document.querySelectorAll(".category-card").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.categoryId === "all"
        );

    });

    renderProducts();

}


/* ==========================================
   REAL-TIME FIRESTORE LISTENERS
========================================== */

function startCatalogueListeners() {

    unsubscribeProducts = onSnapshot(

        collection(db, "products"),

        snapshot => {

            allProducts = snapshot.docs.map(item => ({

                id: item.id,

                ...item.data()

            }));

            renderProducts();

        },

        error => {

            console.error("Products listener error:", error);

            productGrid.innerHTML = `

                <p class="shop-loading">
                    Unable to load products. Please refresh the page.
                </p>

            `;

        }

    );


    unsubscribeCategories = onSnapshot(

        collection(db, "categories"),

        snapshot => {

            allCategories = snapshot.docs.map(item => ({

                id: item.id,

                ...item.data()

            }));

            renderCategories();

            renderProducts();

        },

        error => {

            console.error("Categories listener error:", error);

            dynamicCategoryCards.innerHTML = `
                <p class="shop-loading">
                    Unable to load categories. Please refresh the page.
                </p>
            `;

        }

    );


    unsubscribeCollections = onSnapshot(

        collection(db, "collections"),

        snapshot => {

            allCollections = snapshot.docs.map(item => ({

                id: item.id,

                ...item.data()

            }));

            renderCollections();

        },

        error => {

            console.error("Collections listener error:", error);

            collectionGrid.innerHTML = `

                <p class="shop-loading">
                    Unable to load collections.
                </p>

            `;

        }

    );

}


/* ==========================================
   CLEAN UP LISTENERS
========================================== */

function stopCatalogueListeners() {

    if (unsubscribeProducts) {
        unsubscribeProducts();
        unsubscribeProducts = null;
    }

    if (unsubscribeCategories) {
        unsubscribeCategories();
        unsubscribeCategories = null;
    }

    if (unsubscribeCollections) {
        unsubscribeCollections();
        unsubscribeCollections = null;
    }

}


/* ==========================================
   EVENT LISTENERS
========================================== */

productSearch.addEventListener("input", renderProducts);

sortProducts.addEventListener("change", renderProducts);

categoryFilter.addEventListener("change", () => {
    selectCategory(categoryFilter.value);
});

categoryList.addEventListener("click", event => {
    const button = event.target.closest("[data-category-id]");

    if (!button) return;

    selectCategory(button.dataset.categoryId);
});

collectionGrid.addEventListener("click", event => {
    const card = event.target.closest("[data-collection-id]");

    if (!card) return;

    selectCollection(card.dataset.collectionId);
});

collectionGrid.addEventListener("keydown", event => {
    if (
        event.key !== "Enter" &&
        event.key !== " "
    ) {
        return;
    }

    const card = event.target.closest("[data-collection-id]");

    if (!card) return;

    event.preventDefault();

    selectCollection(card.dataset.collectionId);
});

productGrid.addEventListener("click", event => {

    const image = event.target.closest(".product-image");

    if (image) {
        openProductZoom(image);
        return;
    }

    const button = event.target.closest("[data-product-id]");

    if (!button || button.disabled) return;

    addToCart(button.dataset.productId);

});

productGrid.addEventListener("keydown", event => {

    const image = event.target.closest(".product-image");

    if (!image) return;

    if (event.key === "Enter" || event.key === " ") {

        event.preventDefault();

        openProductZoom(image);

    }

});

document.getElementById("clearFiltersButton")
    .addEventListener("click", resetFilters);

document.getElementById("resetShopButton")
    .addEventListener("click", resetFilters);
/* ==========================================
   APPLICATION INITIALIZATION
========================================== */

async function initializeShop(user) {

    if (!user) {

        stopCatalogueListeners();

        window.location.replace("login.html");

        return;

    }

    currentUser = user;

    try {

        const accessGranted =
            await verifyCustomerAccess(user);

        if (!accessGranted) return;

        await loadCart();

        startCatalogueListeners();

    } catch (error) {

        console.error("Shop initialization error:", error);

        showAccessMessage(
            "We couldn't verify your customer profile. Please sign in again."
        );

    }

}


observeAuthState(async user => {

    console.log(
        "CURRENT FIREBASE USER:",
        user ? user.email : "NOT SIGNED IN"
    );

    if (!user) {

        currentUser = null;

        stopCatalogueListeners();

        window.location.replace("login.html");

        return;

    }

    await initializeShop(user);

});


window.addEventListener("beforeunload", stopCatalogueListeners);

console.log("ANEKYA live storefront initialized.");
