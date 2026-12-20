
import { auth, db } from "../firebase-config.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

const $ = (id) => document.getElementById(id);

const faqForm = $("faqForm");
const faqList = $("adminFaqList");
const saveButton = $("saveFaqButton");

let faqs = [];
let editingId = null;
let unsubscribeFAQs = null;
let isSaving = false;

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showFeedback(
  message,
  success = false,
  target = "faqFormFeedback"
) {
  const element = $(target);
  if (!element) return;

  element.textContent = message;
  element.className = `faq-admin-feedback${success ? " success" : ""}`;
}

function updateStats() {
  $("faqTotal").textContent = faqs.length;

  $("faqActive").textContent =
    faqs.filter((item) => item.active === true).length;

  $("faqInactive").textContent =
    faqs.filter((item) => item.active !== true).length;
}

function renderFAQs() {
  const sorted = [...faqs].sort(
    (a, b) =>
      (Number(a.displayOrder) || 0) -
      (Number(b.displayOrder) || 0)
  );

  $("faqCountLabel").textContent =
    `${sorted.length} ${sorted.length === 1 ? "FAQ" : "FAQs"}`;

  if (!sorted.length) {
    faqList.innerHTML =
      '<p class="faq-admin-empty">No FAQs have been added yet.</p>';
    return;
  }

  faqList.innerHTML = sorted.map((item) => `
    <article class="admin-faq-item">
      <div class="admin-faq-content">
        <div class="admin-faq-meta">
          <span class="admin-faq-order">
            Order: ${Number(item.displayOrder) || 0}
          </span>

          <span class="admin-faq-status ${item.active === true ? "active" : "inactive"}">
            ${item.active === true ? "Active" : "Inactive"}
          </span>
        </div>

        <h3>${escapeHTML(item.question)}</h3>
        <p>${escapeHTML(item.answer)}</p>
      </div>

      <div class="admin-faq-actions">
        <button
          type="button"
          class="faq-edit-button"
          data-edit-id="${escapeHTML(item.id)}">
          Edit
        </button>

        <button
          type="button"
          class="faq-toggle-button"
          data-toggle-id="${escapeHTML(item.id)}"
          data-active="${item.active === true ? "true" : "false"}">
          ${item.active === true ? "Deactivate" : "Activate"}
        </button>

        <button
          type="button"
          class="faq-delete-button"
          data-delete-id="${escapeHTML(item.id)}">
          Delete
        </button>
      </div>
    </article>
  `).join("");
}

function resetForm() {
  faqForm.reset();

  $("faqDisplayOrder").value = 0;
  $("faqIsActive").checked = true;

  editingId = null;

  $("faqFormTitle").textContent = "Add a New FAQ";
  saveButton.textContent = "Add FAQ";
  $("cancelFaqEdit").hidden = true;

  showFeedback("");
}

function editFAQ(id) {
  const item = faqs.find((faq) => faq.id === id);

  if (!item) return;

  editingId = id;

  $("faqQuestion").value = item.question || "";
  $("faqAnswer").value = item.answer || "";
  $("faqDisplayOrder").value = Number(item.displayOrder) || 0;
  $("faqIsActive").checked = item.active === true;

  $("faqFormTitle").textContent = "Edit FAQ";
  saveButton.textContent = "Save Changes";
  $("cancelFaqEdit").hidden = false;

  showFeedback("");

  $("faqQuestion").focus();

  $("faqFormTitle").scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}

// ADD / UPDATE FAQ

faqForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (isSaving) return;

  const question = $("faqQuestion").value.trim();
  const answer = $("faqAnswer").value.trim();
  const displayOrder = Number($("faqDisplayOrder").value);
  const active = $("faqIsActive").checked;

  if (question.length < 5 || question.length > 200) {
    showFeedback("Question must contain between 5 and 200 characters.");
    return;
  }

  if (answer.length < 5 || answer.length > 3000) {
    showFeedback("Answer must contain between 5 and 3000 characters.");
    return;
  }

  if (
    !Number.isInteger(displayOrder) ||
    displayOrder < 0 ||
    displayOrder > 999
  ) {
    showFeedback("Display order must be a whole number from 0 to 999.");
    return;
  }

  const wasEditing = Boolean(editingId);
  const currentEditingId = editingId;

  isSaving = true;
  saveButton.disabled = true;
  saveButton.textContent = "Saving...";

  try {
    const faqData = {
      question,
      answer,
      displayOrder,
      active,
      updatedAt: serverTimestamp()
    };

    if (wasEditing) {
      await updateDoc(
        doc(db, "faqs", currentEditingId),
        faqData
      );
    } else {
      await addDoc(collection(db, "faqs"), {
        ...faqData,
        createdAt: serverTimestamp()
      });
    }

    resetForm();

    showFeedback(
      wasEditing
        ? "FAQ updated successfully."
        : "FAQ added successfully.",
      true
    );

  } catch (error) {
    console.error("FAQ save error:", error);

    showFeedback(
      "Unable to save this FAQ. Please try again."
    );

  } finally {
    isSaving = false;
    saveButton.disabled = false;

    saveButton.textContent = editingId
      ? "Save Changes"
      : "Add FAQ";
  }
});

// EDIT / ACTIVATE / DEACTIVATE / DELETE

faqList.addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit-id]");
  const toggleButton = event.target.closest("[data-toggle-id]");
  const deleteButton = event.target.closest("[data-delete-id]");

  if (editButton) {
    editFAQ(editButton.dataset.editId);
    return;
  }

  if (toggleButton) {
    const id = toggleButton.dataset.toggleId;
    const currentActive = toggleButton.dataset.active === "true";

    toggleButton.disabled = true;

    try {
      await updateDoc(doc(db, "faqs", id), {
        active: !currentActive,
        updatedAt: serverTimestamp()
      });

      showFeedback(
        `FAQ ${currentActive ? "deactivated" : "activated"} successfully.`,
        true,
        "faqListFeedback"
      );

    } catch (error) {
      console.error("FAQ activation error:", error);

      showFeedback(
        "Unable to update FAQ status.",
        false,
        "faqListFeedback"
      );

    } finally {
      toggleButton.disabled = false;
    }

    return;
  }

  if (deleteButton) {
    const id = deleteButton.dataset.deleteId;
    const item = faqs.find((faq) => faq.id === id);

    if (!item) return;

    const confirmed = window.confirm(
      `Delete this FAQ?\n\n${item.question}`
    );

    if (!confirmed) return;

    deleteButton.disabled = true;

    try {
      await deleteDoc(doc(db, "faqs", id));

      if (editingId === id) {
        resetForm();
      }

      showFeedback(
        "FAQ deleted successfully.",
        true,
        "faqListFeedback"
      );

    } catch (error) {
      console.error("FAQ delete error:", error);

      showFeedback(
        "Unable to delete this FAQ.",
        false,
        "faqListFeedback"
      );

    } finally {
      deleteButton.disabled = false;
    }
  }
});

// CANCEL EDITING

$("cancelFaqEdit").addEventListener("click", () => {
  resetForm();
});

// REAL-TIME FIRESTORE LISTENER

function subscribeToFAQs() {
  if (unsubscribeFAQs) {
    unsubscribeFAQs();
  }

  unsubscribeFAQs = onSnapshot(
    collection(db, "faqs"),

    (snapshot) => {
      faqs = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data()
      }));

      updateStats();
      renderFAQs();
    },

    (error) => {
      console.error("FAQ listener error:", error);

      showFeedback(
        "Unable to load FAQs. Check Firestore permissions.",
        false,
        "faqListFeedback"
      );
    }
  );
}

// ADMIN AUTHENTICATION

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("login.html");
    return;
  }

  try {
    const adminSnapshot = await getDoc(
      doc(db, "admin_users", user.uid)
    );

    const admin = adminSnapshot.exists()
      ? adminSnapshot.data()
      : null;

    if (
      !user.emailVerified ||
      !admin ||
      admin.active !== true ||
      admin.role !== "admin" ||
      admin.email !== user.email
    ) {
      await signOut(auth);
      window.location.replace("login.html");
      return;
    }

    subscribeToFAQs();

  } catch (error) {
    console.error("Admin verification error:", error);

    showFeedback(
      "Unable to verify administrator access.",
      false,
      "faqListFeedback"
    );
  }
});

// LOGOUT

$("logoutButton").addEventListener("click", async () => {
  try {
    if (unsubscribeFAQs) {
      unsubscribeFAQs();
    }

    await signOut(auth);
    window.location.replace("login.html");

  } catch (error) {
    console.error("Logout error:", error);

    showFeedback(
      "Unable to log out.",
      false,
      "faqListFeedback"
    );
  }
});
