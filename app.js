
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  updateDoc,
  arrayUnion,
  arrayRemove
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyCZW_122Hq7Esk7vUETw5SwBkwCgQliEf8",
  authDomain: "students-book-d956b.firebaseapp.com",
  projectId: "students-book-d956b",
  storageBucket: "students-book-d956b.firebasestorage.app",
  messagingSenderId: "528811277495",
  appId: "1:528811277495:web:a7a1f9577338aa806fa132",
  measurementId: "G-KP816DPLWQ"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

let currentUser = null;

// Google Login
document.getElementById("googleLogin")?.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    alert("Login नहीं हुआ: " + error.message);
  }
});

// Logout
document.getElementById("logoutButton")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    alert(error.message);
  }
});

// Login Status
onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  const loginArea = document.getElementById("loginArea");
  const userArea = document.getElementById("userArea");
  const userName = document.getElementById("userName");

  if (user) {
    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      const selectedRole =
        document.getElementById("userRole")?.value || "Student";

      await setDoc(userRef, {
        name: user.displayName || "User",
        email: user.email,
        photo: user.photoURL || "",
        role: selectedRole,
        createdAt: serverTimestamp()
      });
    }

    if (loginArea) loginArea.style.display = "none";
    if (userArea) userArea.style.display = "block";
    if (userName) userName.textContent = user.displayName || "User";

  } else {
    if (loginArea) loginArea.style.display = "block";
    if (userArea) userArea.style.display = "none";
  }
});

// Create Post
window.createPost = async function () {
  if (!currentUser) {
    alert("पहले Google Login करें।");
    return;
  }

  const postInput = document.getElementById("postInput");
  const text = postInput?.value.trim();

  if (!text) {
    alert("कुछ लिखकर पोस्ट करें।");
    return;
  }

  try {
    await addDoc(collection(db, "posts"), {
      text: text,
      userId: currentUser.uid,
      userName: currentUser.displayName || "User",
      userPhoto: currentUser.photoURL || "",
      likes: [],
      createdAt: serverTimestamp()
    });

    postInput.value = "";
    alert("पोस्ट सफलतापूर्वक हो गई!");

  } catch (error) {
    alert("पोस्ट नहीं हुई: " + error.message);
  }
};

// Load Posts
const postsQuery = query(
  collection(db, "posts"),
  orderBy("createdAt", "desc")
);

onSnapshot(postsQuery, (snapshot) => {
  const feed = document.getElementById("feed");
  if (!feed) return;

  feed.innerHTML = "";

  snapshot.forEach((postDoc) => {
    const post = postDoc.data();
    const postId = postDoc.id;

    const card = document.createElement("div");
    card.className = "post-card";

    const heading = document.createElement("h3");
    heading.textContent = post.userName || "User";

    const content = document.createElement("p");
    content.textContent = post.text || "";

    const likeButton = document.createElement("button");
    const liked = currentUser && (post.likes || []).includes(currentUser.uid);
    likeButton.textContent = `❤️ ${ (post.likes || []).length } Like`;

    likeButton.onclick = () => toggleLike(postId, post.likes || []);

    const commentButton = document.createElement("button");
    commentButton.textContent = "💬 Comment";
    commentButton.onclick = () => addComment(postId);

    card.appendChild(heading);
    card.appendChild(content);
    card.appendChild(likeButton);
    card.appendChild(commentButton);

    feed.appendChild(card);
  });
});

// Like / Unlike
async function toggleLike(postId, likes) {
  if (!currentUser) {
    alert("पहले Login करें।");
    return;
  }

  try {
    const postRef = doc(db, "posts", postId);

    if (likes.includes(currentUser.uid)) {
      await updateDoc(postRef, {
        likes: arrayRemove(currentUser.uid)
      });
    } else {
      await updateDoc(postRef, {
        likes: arrayUnion(currentUser.uid)
      });
    }
  } catch (error) {
    alert("Like नहीं हुआ: " + error.message);
  }
}

// Add Comment
async function addComment(postId) {
  if (!currentUser) {
    alert("पहले Login करें।");
    return;
  }

  const comment = prompt("अपना कमेंट लिखें:");
  if (!comment || !comment.trim()) return;

  try {
    await addDoc(
      collection(db, "posts", postId, "comments"),
      {
        text: comment.trim(),
        userId: currentUser.uid,
        userName: currentUser.displayName || "User",
        createdAt: serverTimestamp()
      }
    );

    alert("कमेंट जुड़ गया!");

  } catch (error) {
    alert("कमेंट नहीं हुआ: " + error.message);
  }
}

console.log("Students Book Firebase Connected!");
