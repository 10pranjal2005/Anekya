
import { auth, db } from "../firebase-config.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    doc,
    getDoc,
    onSnapshot,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const adminEmail = document.getElementById("adminEmail");
const logoutButton = document.getElementById("logoutButton");

const homepageReference = doc(db, "site_content", "homepage");

const homepageForm = document.getElementById("homepageForm");
const saveHomepageButton = document.getElementById("saveHomepageButton");

const homepageMessage = document.getElementById("homepageMessage");

const announcementText = document.getElementById("announcementText");
const showAnnouncement = document.getElementById("showAnnouncement");
const saveAnnouncementButton = document.getElementById("saveAnnouncementButton");
const announcementMessage = document.getElementById("announcementMessage");

const imageInputs = Array.from({ length: 5 }, (_, index) =>
    document.getElementById(`heroImage${index + 1}`)
);

const imagePreviews = Array.from({ length: 5 }, (_, index) =>
    document.getElementById(`heroPreview${index + 1}`)
);

const jewelleryFields = {
    title: document.getElementById("jewelleryCardTitle"),
    imageUrl: document.getElementById("jewelleryCardImage"),
    buttonText: document.getElementById("jewelleryCardButton"),
    link: document.getElementById("jewelleryCardLink"),
    preview: document.getElementById("jewelleryCardPreview")
};

const exclusiveFields = {
    title: document.getElementById("exclusiveCardTitle"),
    imageUrl: document.getElementById("exclusiveCardImage"),
    buttonText: document.getElementById("exclusiveCardButton"),
    link: document.getElementById("exclusiveCardLink"),
    preview: document.getElementById("exclusiveCardPreview")
};

let currentUser = null;
let stopHomepageListener = null;
let isSavingHomepage = false;
let isSavingAnnouncement = false;

function showMessage(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("error", isError);
}

function isValidImageUrl(value) {
    if (!value.trim()) return true;

    try {
        const url = new URL(value.trim());
        return ["https:", "http:"].includes(url.protocol);
    } catch {
        return false;
    }
}

function isValidDestination(value) {
    const trimmed = value.trim();

    if (!trimmed) return false;

    if (/^(javascript|data|vbscript):/i.test(trimmed)) {
        return false;
    }

    try {
        const url = new URL(trimmed, window.location.href);
        return ["https:", "http:"].includes(url.protocol);
    } catch {
        return false;
    }
}

function updateImagePreview(input, preview) {
    const url = input.value.trim();

    if (!url || !isValidImageUrl(url)) {
        preview.hidden = true;
        preview.removeAttribute("src");
        return;
    }

    preview.src = url;
    preview.hidden = false;
}

imageInputs.forEach((input, index) => {
    input.addEventListener("input", () => {
        updateImagePreview(input, imagePreviews[index]);
    });

    imagePreviews[index].addEventListener("error", () => {
        imagePreviews[index].hidden = true;
        showMessage(
            homepageMessage,
            `Slide ${index + 1} image could not be loaded. Check its URL.`,
            true
        );
    });
});

[jewelleryFields, exclusiveFields].forEach(fields => {
    fields.imageUrl.addEventListener("input", () => {
        updateImagePreview(fields.imageUrl, fields.preview);
    });

    fields.preview.addEventListener("error", () => {
        fields.preview.hidden = true;
        showMessage(
            homepageMessage,
            "The collection card image could not be loaded. Check its URL.",
            true
        );
    });
});

function populateCardFields(fields, savedData, defaults) {
    fields.title.value = savedData?.title ?? defaults.title;
    fields.imageUrl.value = savedData?.imageUrl ?? "";
    fields.buttonText.value = savedData?.buttonText ?? defaults.buttonText;
    fields.link.value = savedData?.link ?? defaults.link;

    updateImagePreview(fields.imageUrl, fields.preview);
}

function loadHomepage() {
    if (stopHomepageListener) stopHomepageListener();

    stopHomepageListener = onSnapshot(
        homepageReference,
        snapshot => {
            const data = snapshot.exists() ? snapshot.data() : {};

            const savedImages = Array.isArray(data.heroImageUrls)
                ? data.heroImageUrls
                : [data.heroImageUrl || ""];

            imageInputs.forEach((input, index) => {
                input.value = savedImages[index] || "";
                updateImagePreview(input, imagePreviews[index]);
            });

            const cards = data.collectionCards || {};

            populateCardFields(
                jewelleryFields,
                cards.jewelleries,
                {
                    title: "JEWELLERIES",
                    buttonText: "Shop Now",
                    link: "jewellery.html"
                }
            );

            populateCardFields(
                exclusiveFields,
                cards.exclusive,
                {
                    title: "EXCLUSIVE COLLECTION",
                    buttonText: "Explore Now",
                    link: "exclusive-collection.html"
                }
            );

            announcementText.value = data.announcementText || "";
            showAnnouncement.checked = data.showAnnouncement === true;
        },
        error => {
            console.error("Homepage loading error:", error);
            showMessage(
                homepageMessage,
                "Unable to load homepage settings. Check Firestore permissions.",
                true
            );
        }
    );
}

async function saveFields(fields) {
    if (!currentUser) {
        throw new Error("Administrator session is not available.");
    }

    await setDoc(homepageReference, {
        ...fields,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid
    }, { merge: true });
}

// SAVE HERO CAROUSEL AND COLLECTION CARDS
homepageForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (isSavingHomepage) return;

    const images = imageInputs.map(input => input.value.trim());

    for (let index = 0; index < images.length; index++) {
        if (!isValidImageUrl(images[index])) {
            showMessage(
                homepageMessage,
                `Please enter a valid URL for Slide ${index + 1}.`,
                true
            );
            imageInputs[index].focus();
            return;
        }
    }

    if (!images.some(Boolean)) {
        showMessage(
            homepageMessage,
            "Please enter at least one carousel image URL.",
            true
        );
        imageInputs[0].focus();
        return;
    }

    const cardConfigurations = [
        {
            fields: jewelleryFields,
            name: "Jewelleries"
        },
        {
            fields: exclusiveFields,
            name: "Exclusive Collection"
        }
    ];

    for (const card of cardConfigurations) {
        const fields = card.fields;

        if (
            !fields.title.value.trim() ||
            !fields.buttonText.value.trim() ||
            !fields.link.value.trim()
        ) {
            showMessage(
                homepageMessage,
                `Please complete the title, button text and destination for ${card.name}.`,
                true
            );
            return;
        }

        if (!isValidImageUrl(fields.imageUrl.value)) {
            showMessage(
                homepageMessage,
                `Please enter a valid image URL for ${card.name}.`,
                true
            );
            fields.imageUrl.focus();
            return;
        }

        if (!isValidDestination(fields.link.value)) {
            showMessage(
                homepageMessage,
                `Please enter a valid destination link for ${card.name}.`,
                true
            );
            fields.link.focus();
            return;
        }
    }

    isSavingHomepage = true;
    saveHomepageButton.disabled = true;
    saveHomepageButton.textContent = "Saving...";

    try {
        await saveFields({
            heroImageUrls: images,
            heroImageUrl: images.find(Boolean) || "",

            collectionCards: {
                jewelleries: {
                    title: jewelleryFields.title.value.trim(),
                    imageUrl: jewelleryFields.imageUrl.value.trim(),
                    buttonText: jewelleryFields.buttonText.value.trim(),
                    link: jewelleryFields.link.value.trim()
                },

                exclusive: {
                    title: exclusiveFields.title.value.trim(),
                    imageUrl: exclusiveFields.imageUrl.value.trim(),
                    buttonText: exclusiveFields.buttonText.value.trim(),
                    link: exclusiveFields.link.value.trim()
                }
            }
        });

        showMessage(
            homepageMessage,
            "Homepage carousel and collection cards saved successfully."
        );

    } catch (error) {
        console.error("Homepage save error:", error);
        showMessage(
            homepageMessage,
            "Unable to save homepage settings: " + error.message,
            true
        );
    } finally {
        isSavingHomepage = false;
        saveHomepageButton.disabled = false;
        saveHomepageButton.textContent = "Save Homepage Settings";
    }
});

// SAVE ANNOUNCEMENT SEPARATELY
saveAnnouncementButton.addEventListener("click", async () => {
    if (isSavingAnnouncement) return;

    isSavingAnnouncement = true;
    saveAnnouncementButton.disabled = true;
    saveAnnouncementButton.textContent = "Saving...";

    try {
        await saveFields({
            announcementText: announcementText.value.trim(),
            showAnnouncement: showAnnouncement.checked
        });

        showMessage(
            announcementMessage,
            "Announcement settings saved successfully."
        );

    } catch (error) {
        console.error("Announcement save error:", error);
        showMessage(
            announcementMessage,
            "Unable to save announcement: " + error.message,
            true
        );
    } finally {
        isSavingAnnouncement = false;
        saveAnnouncementButton.disabled = false;
        saveAnnouncementButton.textContent = "Save Announcement";
    }
});

// ADMIN AUTHENTICATION
onAuthStateChanged(auth, async user => {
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

        const adminSnapshot = await getDoc(
            doc(db, "admin_users", user.uid)
        );

        if (!adminSnapshot.exists()) {
            await signOut(auth);
            window.location.replace("login.html");
            return;
        }

        const adminData = adminSnapshot.data();

        if (
            adminData.active !== true ||
            adminData.role !== "admin" ||
            adminData.email !== user.email
        ) {
            await signOut(auth);
            window.location.replace("login.html");
            return;
        }

        currentUser = user;
        adminEmail.textContent = user.email;

        loadHomepage();

    } catch (error) {
        console.error("Admin verification failed:", error);
        showMessage(
            homepageMessage,
            "Unable to verify administrator access.",
            true
        );
    }
});

// LOGOUT
logoutButton.addEventListener("click", async () => {
    if (stopHomepageListener) stopHomepageListener();

    try {
        await signOut(auth);
        window.location.replace("login.html");
    } catch (error) {
        console.error("Logout failed:", error);
        showMessage(
            homepageMessage,
            "Unable to sign out.",
            true
        );
    }
});

window.addEventListener("beforeunload", () => {
    if (stopHomepageListener) stopHomepageListener();
});
