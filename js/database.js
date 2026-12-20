
/* ==========================================
   ANEKYA - FIRESTORE DATABASE SERVICE
========================================== */

import {

    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    orderBy,
    limit,
    serverTimestamp,
    onSnapshot,
    runTransaction

} from
"https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

import { db } from "./firebase-config.js";


// GET SINGLE DOCUMENT

export async function getDocument(collectionName, documentId) {

    const reference = doc(
        db,
        collectionName,
        documentId
    );

    const snapshot = await getDoc(reference);

    if (!snapshot.exists()) {
        return null;
    }

    return {
        id: snapshot.id,
        ...snapshot.data()
    };

}


// GET COLLECTION

export async function getCollection(collectionName) {

    const reference = collection(
        db,
        collectionName
    );

    const snapshot = await getDocs(reference);

    return snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
    }));

}


// CREATE OR REPLACE DOCUMENT

export async function saveDocument(
    collectionName,
    documentId,
    data
) {

    const reference = doc(
        db,
        collectionName,
        documentId
    );

    await setDoc(reference, {
        ...data,
        updatedAt: serverTimestamp()
    });

}


// ADD DOCUMENT WITH AUTOMATIC ID

export async function addDocument(
    collectionName,
    data
) {

    const reference = collection(
        db,
        collectionName
    );

    return await addDoc(reference, {

        ...data,

        createdAt: serverTimestamp(),

        updatedAt: serverTimestamp()

    });

}


// UPDATE DOCUMENT

export async function updateDocument(
    collectionName,
    documentId,
    data
) {

    const reference = doc(
        db,
        collectionName,
        documentId
    );

    await updateDoc(reference, {

        ...data,

        updatedAt: serverTimestamp()

    });

}


// DELETE DOCUMENT

export async function deleteDocument(
    collectionName,
    documentId
) {

    const reference = doc(
        db,
        collectionName,
        documentId
    );

    await deleteDoc(reference);

}


// REAL-TIME COLLECTION LISTENER

export function listenToCollection(
    collectionName,
    callback
) {

    const reference = collection(
        db,
        collectionName
    );

    return onSnapshot(reference, snapshot => {

        const data = snapshot.docs.map(item => ({

            id: item.id,

            ...item.data()

        }));

        callback(data);

    });

}


// EXPORT ADVANCED FIRESTORE UTILITIES

export {
    db,
    collection,
    doc,
    query,
    where,
    orderBy,
    limit,
    serverTimestamp,
    runTransaction
};
