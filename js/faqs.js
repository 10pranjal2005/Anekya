
import { db } from "./firebase-config.js";
import {
  collection,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// Keep these details identical to js/contact.js.
const CONTACT_DETAILS = {
  instagram: "https://www.instagram.com/anekya.co/",
  email: "sneewee006@gmail.com",
  whatsapp: "918777643832"
};

document.getElementById("faqInstagram").href = CONTACT_DETAILS.instagram;
document.getElementById("faqEmail").href = `mailto:${CONTACT_DETAILS.email}`;
const whatsappMessage = encodeURIComponent(
  "Hello ANEKYA! \n\nI came across your jewellery collection and would love to know more about your products.\n\nCould you please assist me with my enquiry?\n\nThank you! "
);

document.getElementById("faqWhatsApp").href =
  `https://wa.me/${CONTACT_DETAILS.whatsapp}?text=${whatsappMessage}`;

const faqList = document.getElementById("faqList");

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function renderFAQs(snapshot) {
  const activeFAQs = snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .filter((item) => item.active === true)
    .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

  if (!activeFAQs.length) {
    faqList.innerHTML = `
      <div class="faq-empty">
        Our FAQs are being updated. Please contact us if you need assistance.
      </div>`;
    return;
  }

  faqList.innerHTML = activeFAQs.map((item, index) => `
    <details class="faq-item">
      <summary class="faq-question">
        <span>${escapeHTML(item.question)}</span>
        <span class="faq-plus" aria-hidden="true">+</span>
      </summary>
      <div class="faq-answer">${escapeHTML(item.answer)}</div>
    </details>
  `).join("");

  // Keep only one answer expanded at a time.
  faqList.querySelectorAll(".faq-item").forEach((item) => {
    item.addEventListener("toggle", () => {
      if (item.open) {
        faqList.querySelectorAll(".faq-item").forEach((other) => {
          if (other !== item) other.open = false;
        });
      }
    });
  });
}

onSnapshot(
  collection(db, "faqs"),
  renderFAQs,
  (error) => {
    console.error("FAQ loading error:", error);
    faqList.innerHTML = `
      <div class="faq-empty">
        Unable to load FAQs right now. Please try again later.
      </div>`;
  }
);
