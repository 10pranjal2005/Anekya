
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const {
  getFirestore,
  FieldValue,
} = require("firebase-admin/firestore");

const keyPath =
  "D:/Pranjal/Apps/firebase-credentials/anekya-474d5-firebase-adminsdk-fbsvc-5e98c7a698.json";

const serviceAccount = require(keyPath);

const app = initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore(app);
const auth = getAuth(app);

const adminEmails = [
  "pranjalkundu2005@gmail.com",
  "sarruprajapati01@gmail.com",
  "snehadav2006@gmail.com",
];

const categories = [
  ["earings", "EARINGS", 1],
  ["hand-accessories", "HAND ACCESSORIES", 2],
  ["rings", "RINGS", 3],
  ["necklace-chokers", "NECKLACE AND CHOKERS", 4],
  ["hair-accessories", "HAIR ACCESSORIES", 5],
  ["other", "OTHER", 6],
];

const collections = [
  ["best-seller", "BEST SELLER", 1],
  ["occasion-oriented", "OCCASION ORIENTED", 2],
  ["personalized", "PERSONALIZED", 3],
];

async function createIfMissing(collectionName, id, data) {
  const ref = db.collection(collectionName).doc(id);
  const existing = await ref.get();

  if (existing.exists) {
    console.log(`Already exists: ${collectionName}/${id}`);
    return;
  }

  await ref.create({
    ...data,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  console.log(`Created: ${collectionName}/${id}`);
}

async function initializeStore() {
  await createIfMissing("site_content", "homepage", {
    brandName: "ANEKYA",
    heroTitle: "Elegance in Every Detail",
    heroSubtitle: "Jewellery that tells your story.",
    heroImageUrl: "",
    announcementText: "",
    showAnnouncement: false,
  });

  await createIfMissing("site_content", "general", {
    brandName: "ANEKYA",
    contactEmail: "",
    whatsappNumber: "",
    instagramUrl: "",
    shippingMessage: "",
    returnPolicy: "",
    aboutText: "",
  });

  await createIfMissing("payment_settings", "upi", {
    upiId: "",
    payeeName: "ANEKYA",
    paymentNotePrefix: "ANEKYA Order",
    codExtraCharge: 20,
    codEnabled: true,
    upiEnabled: true,
  });

  for (const [id, name, sortOrder] of categories) {
    await createIfMissing("categories", id, {
      name,
      imageUrl: "",
      active: true,
      sortOrder,
    });
  }

  for (const [id, name, sortOrder] of collections) {
    await createIfMissing("collections", id, {
      name,
      imageUrl: "",
      active: true,
      sortOrder,
    });
  }
}

async function provisionAdmins() {
  for (const email of adminEmails) {
    try {
      const user = await auth.getUserByEmail(email);

      console.log(`Checking account: ${email}`);
      console.log(`Email verified: ${user.emailVerified}`);

      if (!user.emailVerified) {
        console.log(`NOT PROVISIONED — verification required: ${email}`);
        continue;
      }

      const ref = db.collection("admin_users").doc(user.uid);
      const existing = await ref.get();

      if (existing.exists) {
        console.log(`Admin already exists: ${email}`);
        continue;
      }

      await ref.create({
        uid: user.uid,
        email: user.email,
        role: "admin",
        active: true,
        createdAt: FieldValue.serverTimestamp(),
      });

      console.log(`Admin successfully provisioned: ${email}`);

    } catch (error) {
      if (error.code === "auth/user-not-found") {
        console.log(`Account not found: ${email}`);
      } else {
        console.error(`Error for ${email}:`, error.message);
      }
    }
  }
}

async function main() {
  try {
    console.log("\nStarting ANEKYA initialization...\n");

    await initializeStore();

    console.log("\nStorefront initialization completed.\n");

    await provisionAdmins();

    console.log("\nANEKYA initialization completed.");
  } catch (error) {
    console.error("\nInitialization failed:", error);
    process.exitCode = 1;
  } finally {
    await app.delete();
  }
}

main();
