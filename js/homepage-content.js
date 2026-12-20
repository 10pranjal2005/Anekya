
import { db } from "./firebase-config.js";
import { observeAuthState } from "./auth.js";
import {
    doc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const heroSection = document.getElementById("heroSection");
const announcement = document.getElementById("homepageAnnouncement");
const announcementText = document.getElementById("homepageAnnouncementText");
const indicators = document.getElementById("homepageCarouselIndicators");
const previousButton = document.getElementById(
    "homepageCarouselPrevious"
);

const nextButton = document.getElementById(
    "homepageCarouselNext"
);

let slideImages = [];
let currentSlide = 0;
let carouselTimer = null;
let activeLayer = 0;
let slideLayers = [];

function validUrl(value) {
    try {
        const url = new URL(value);
        return ["https:", "http:"].includes(url.protocol)
            ? url.href
            : null;
    } catch {
        return null;
    }
}

function safeDestination(value, fallback) {
    const destination = String(value || "").trim();

    if (!destination || /^(javascript|data|vbscript):/i.test(destination)) {
        return fallback;
    }

    try {
        const url = new URL(destination, window.location.href);

        if (!["https:", "http:"].includes(url.protocol)) {
            return fallback;
        }

        return url.href;
    } catch {
        return fallback;
    }
}

// HERO CAROUSEL
function showSlide(index) {
    if (!slideImages.length || slideLayers.length !== 2) return;

    currentSlide = index % slideImages.length;

    const nextLayer = 1 - activeLayer;
    const nextElement = slideLayers[nextLayer];
    const currentElement = slideLayers[activeLayer];

    nextElement.style.backgroundImage =
        `url("${slideImages[currentSlide]}")`;

    nextElement.classList.add("visible");
    currentElement.classList.remove("visible");

    activeLayer = nextLayer;

    indicators.querySelectorAll("button").forEach((button, buttonIndex) => {
        const active = buttonIndex === currentSlide;

        button.classList.toggle("active", active);
        button.setAttribute("aria-current", active ? "true" : "false");
    });
}

function restartCarouselTimer() {
    if (carouselTimer) {
        clearInterval(carouselTimer);
        carouselTimer = null;
    }

    if (slideImages.length > 1) {
        carouselTimer = setInterval(() => {
            showSlide((currentSlide + 1) % slideImages.length);
        }, 5000);
    }
}

function navigateSlide(direction) {
    if (slideImages.length <= 1) return;

    const nextIndex =
        (currentSlide + direction + slideImages.length) %
        slideImages.length;

    showSlide(nextIndex);
    restartCarouselTimer();
}

previousButton?.addEventListener("click", () => {
    navigateSlide(-1);
});

nextButton?.addEventListener("click", () => {
    navigateSlide(1);
});

function startCarousel() {
    if (carouselTimer) {
        clearInterval(carouselTimer);
        carouselTimer = null;
    }

    indicators.replaceChildren();

    slideLayers = Array.from(
        heroSection.querySelectorAll(".hero-image-layer")
    );

    if (slideLayers.length !== 2) {
        console.error(
            "ANEKYA carousel requires exactly two hero image layers."
        );
        return;
    }

    slideLayers.forEach(layer => {
        layer.classList.remove("visible");
        layer.style.backgroundImage = "";
    });

    if (!slideImages.length) return;

    slideImages.forEach((url, index) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "homepage-carousel-dot";
        button.setAttribute("aria-label", `Show slide ${index + 1}`);

        button.addEventListener("click", () => {
            showSlide(index);
            restartCarouselTimer();
        });

        indicators.appendChild(button);
    });

    currentSlide = 0;
    activeLayer = 0;

    slideLayers[0].style.backgroundImage =
        `url("${slideImages[0]}")`;

    slideLayers[0].classList.add("visible");
    slideLayers[1].classList.remove("visible");

    indicators.querySelectorAll("button")[0]?.classList.add("active");

    restartCarouselTimer();
}

// HOMEPAGE COLLECTION CARDS
function updateCollectionCard(options) {
    const {
        data,
        card,
        image,
        icon,
        title,
        button,
        fallbackTitle,
        fallbackButton,
        fallbackLink,
        fallbackAlt
    } = options;

    const cardData = data || {};

    const imageUrl = validUrl(
        String(cardData.imageUrl || "").trim()
    );

    const destination = safeDestination(
        cardData.link,
        fallbackLink
    );

    card.href = destination;
    card.setAttribute(
        "aria-label",
        `Explore ${cardData.title || fallbackTitle}`
    );

    title.textContent = String(
        cardData.title || fallbackTitle
    );

    button.textContent = String(
        cardData.buttonText || fallbackButton
    );

    if (imageUrl) {
        image.src = imageUrl;
        image.alt = String(cardData.title || fallbackAlt);
        image.hidden = false;
        icon.hidden = true;
    } else {
        image.hidden = true;
        image.removeAttribute("src");
        icon.hidden = false;
    }
}

function updateHomepageCards(data) {
    const cards = data.collectionCards || {};

    updateCollectionCard({
        data: cards.jewelleries,

        card: document.getElementById("jewelleriesCard"),
        image: document.getElementById("jewelleriesCardImage"),
        icon: document.getElementById("jewelleriesCardIcon"),
        title: document.getElementById("jewelleriesCardTitle"),
        button: document.getElementById("jewelleriesCardButton"),

        fallbackTitle: "JEWELLERIES",
        fallbackButton: "Shop Now",
        fallbackLink: "jewellery.html",
        fallbackAlt: "Jewelleries collection"
    });

    updateCollectionCard({
        data: cards.exclusive,

        card: document.getElementById("exclusiveCollectionCard"),
        image: document.getElementById("exclusiveCollectionCardImage"),
        icon: document.getElementById("exclusiveCollectionCardIcon"),
        title: document.getElementById("exclusiveCollectionCardTitle"),
        button: document.getElementById("exclusiveCollectionCardButton"),

        fallbackTitle: "EXCLUSIVE COLLECTION",
        fallbackButton: "Explore Now",
        fallbackLink: "exclusive-collection.html",
        fallbackAlt: "Exclusive jewellery collection"
    });
}

// LIVE FIRESTORE HOMEPAGE DATA
const stopHomepageListener = onSnapshot(
    doc(db, "site_content", "homepage"),

    snapshot => {
        if (!snapshot.exists()) return;

        const data = snapshot.data();

        const savedImages = Array.isArray(data.heroImageUrls)
            ? data.heroImageUrls
            : [data.heroImageUrl || ""];

        slideImages = savedImages
            .map(value => validUrl(String(value || "").trim()))
            .filter(Boolean);

        startCarousel();

        if (announcement && announcementText) {
            announcement.hidden = data.showAnnouncement !== true;

            announcementText.textContent =
                String(data.announcementText || "").trim();
        }

        updateHomepageCards(data);
    },

    error => {
        console.error("Homepage content loading error:", error);
    }
);
// ==========================================
// HOMEPAGE AUTHENTICATION PROTECTION
// ==========================================

observeAuthState(user => {

    if (!user) {
        window.location.replace("login.html");
        return;
    }

});
window.addEventListener("beforeunload", () => {
    if (carouselTimer) {
        clearInterval(carouselTimer);
    }

    stopHomepageListener();
});
