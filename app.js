
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  updateProfile,
  signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  addDoc,
  collection,
  query,
  orderBy,
  onSnapshot,
  getDocs,
  updateDoc,
  arrayUnion,
  arrayRemove,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyCZW_122Hq7Esk7vUETw5SwBkwCgQliEf8",
  authDomain: "students-book-d956b.firebaseapp.com",
  projectId: "students-book-d956b",
  storageBucket: "students-book-d956b.firebasestorage.app",
  messagingSenderId: "528811277495",
  appId: "1:528811277495:web:a7f1f9577338aa806fa132",
  measurementId: "G-KP816DPLWQ"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

let currentUser = null;
let selectedChatUser = null;
let stopPosts = null;
let stopMessages = null;
let allUsers = [];

const $ = id => document.getElementById(id);

function showMessage(message) {
  $("authMessage").textContent = message;
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showPage(pageId) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.classList.remove("active");
  });

  $(pageId).classList.add("active");

  const activeButton = document.querySelector(
    `.nav-btn[data-page="${pageId}"]`
  );

  if (activeButton) activeButton.classList.add("active");
}

function getErrorMessage(error) {
  const messages = {
    "auth/email-already-in-use": "यह Email पहले से रजिस्टर है। Login करें।",
    "auth/invalid-email": "Email सही नहीं है।",
    "auth/weak-password": "Password कम से कम 6 अक्षर का रखें।",
    "auth/invalid-credential": "Email या Password गलत है।",
    "auth/popup-closed-by-user": "Google Login बंद कर दिया गया।",
    "auth/unauthorized-domain": "Firebase में वेबसाइट का Domain जोड़ें।",
    "permission-denied": "Firebase Firestore Rules में अनुमति नहीं मिली।"
  };

  return messages[error.code] || error.message || "कुछ गलती हुई है।";
}

// Signup
$("signupForm").addEventListener("submit", async event => {
  event.preventDefault();

  const name = $("signupName").value.trim();
  const email = $("signupEmail").value.trim();
  const password = $("signupPassword").value;
  const role = $("signupRole").value;

  if (!name || !email || password.length < 6) {
    showMessage("सभी जानकारी सही से भरें।");
    return;
  }

  try {
    showMessage("Account बनाया जा रहा है...");

    const result = await createUserWithEmailAndPassword(
      auth, email, password
    );

    await updateProfile(result.user, {
      displayName: name
    });

    await setDoc(doc(db, "users", result.user.uid), {
      name,
      email,
      role,
      bio: "",
      photo: "",
      createdAt: serverTimestamp()
    }, { merge: true });

    $("signupForm").reset();
    showMessage("Account बन गया!");
  } catch (error) {
    console.error(error);
    showMessage(getErrorMessage(error));
  }
});

// Login
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  try {
    showMessage("Login हो रहा है...");

    await signInWithEmailAndPassword(
      auth,
      $("loginEmail").value.trim(),
      $("loginPassword").value
    );

    $("loginForm").reset();
    showMessage("");
  } catch (error) {
    console.error(error);
    showMessage(getErrorMessage(error));
  }
});

// Google Login / Signup
async function googleLogin() {
  try {
    showMessage("Google Account खुल रहा है...");

    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    console.error(error);

    if (
      error.code === "auth/popup-blocked" ||
      error.code === "auth/operation-not-supported-in-this-environment"
    ) {
      await signInWithRedirect(auth, googleProvider);
    } else {
      showMessage(getErrorMessage(error));
    }
  }
}

$("googleSignup").addEventListener("click", googleLogin);
$("googleLogin").addEventListener("click", googleLogin);

getRedirectResult(auth).catch(error => {
  console.error(error);
  showMessage(getErrorMessage(error));
});

// User Profile
async function loadProfile(user) {
  const userRef = doc(db, "users", user.uid);
  const snapshot = await getDoc(userRef);

  if (!snapshot.exists()) {
    await setDoc(userRef, {
      name: user.displayName || "Student",
      email: user.email || "",
      role: "Student",
      bio: "",
      photo: ""
    }, { merge: true });
  }

  const profile = (await getDoc(userRef)).data();

  $("profileName").value = profile.name || user.displayName || "";
  $("profileBio").value = profile.bio || "";

  $("profileDetails").innerHTML = `
    <h3>${escapeHTML(profile.name || "User")}</h3>
    <p>${escapeHTML(profile.role || "Student")}</p>
    <p>${escapeHTML(profile.email || user.email || "")}</p>
  `;
}

// Save Profile
$("saveProfile").addEventListener("click", async () => {
  if (!currentUser) return;

  try {
    const name = $("profileName").value.trim();
    const bio = $("profileBio").value.trim();

    await updateProfile(currentUser, { displayName: name });

    await setDoc(doc(db, "users", currentUser.uid), {
      name,
      bio
    }, { merge: true });

    await loadProfile(currentUser);
    alert("Profile Save हो गई!");
  } catch (error) {
    console.error(error);
    alert(getErrorMessage(error));
  }
});

// Create Post
$("createPostButton").addEventListener("click", async () => {
  if (!currentUser) return;

  const text = $("postText").value.trim();

  if (!text) {
    alert("कुछ लिखकर पोस्ट करें।");
    return;
  }

  try {
    await addDoc(collection(db, "posts"), {
      userId: currentUser.uid,
      userName: currentUser.displayName || "Student",
      text,
      likes: [],
      createdAt: serverTimestamp()
    });

    $("postText").value = "";
    showPage("homeSection");
  } catch (error) {
    console.error(error);
    alert(getErrorMessage(error));
  }
});

// Load Home Feed
function loadPosts() {
  if (stopPosts) stopPosts();

  const postsQuery = query(
    collection(db, "posts"),
    orderBy("createdAt", "desc")
  );

  stopPosts = onSnapshot(postsQuery, snapshot => {
    const feed = $("feed");
    feed.innerHTML = "";

    if (snapshot.empty) {
      feed.innerHTML = "<p>अभी कोई पोस्ट नहीं है। पहली पोस्ट आप करें!</p>";
      return;
    }

    snapshot.forEach(postDoc => {
      const post = postDoc.data();
      const id = postDoc.id;
      const liked = (post.likes || []).includes(currentUser.uid);

      const div = document.createElement("div");
      div.className = "post";
      div.id = "post-" + id;

      div.innerHTML = `
        <strong>${escapeHTML(post.userName || "Student")}</strong>
        <small> · Students Book</small>
        <p>${escapeHTML(post.text || "")}</p>
        <div class="post-actions">
          <button class="like-btn">${liked ? "❤️ Liked" : "♡ Like"} (${(post.likes || []).length})</button>
          <button class="share-btn">Share</button>
        </div>
      `;

      div.querySelector(".like-btn").addEventListener("click", async () => {
        const postRef = doc(db, "posts", id);

        try {
          if (liked) {
            await updateDoc(postRef, {
              likes: arrayRemove(currentUser.uid)
            });
          } else {
            await updateDoc(postRef, {
              likes: arrayUnion(currentUser.uid)
            });
          }
        } catch (error) {
          alert(getErrorMessage(error));
        }
      });

      div.querySelector(".share-btn").addEventListener("click", async () => {
        const shareText = post.text || "";
        const shareUrl = location.origin + location.pathname + "#post-" + id;

        try {
          if (navigator.share) {
            await navigator.share({
              title: "Students Book",
              text: shareText,
              url: shareUrl
            });
          } else {
            await navigator.clipboard.writeText(shareText + "\n" + shareUrl);
            alert("Post का लिंक Copy हो गया!");
          }
        } catch (error) {
          console.log(error);
        }
      });

      feed.appendChild(div);
    });
  }, error => {
    console.error(error);
    $("feed").textContent = getErrorMessage(error);
  });
}

// Search Students and Teachers
async function loadUsers() {
  try {
    const snapshot = await getDocs(collection(db, "users"));

    allUsers = [];

    snapshot.forEach(userDoc => {
      if (userDoc.id !== currentUser.uid) {
        allUsers.push({
          uid: userDoc.id,
          ...userDoc.data()
        });
      }
    });

    renderUsers(allUsers);
  } catch (error) {
    console.error(error);
    $("searchResults").textContent = getErrorMessage(error);
  }
}

function renderUsers(users) {
  const results = $("searchResults");
  results.innerHTML = "";

  if (!users.length) {
    results.textContent = "कोई दूसरा User अभी नहीं मिला।";
    return;
  }

  users.forEach(user => {
    const div = document.createElement("div");
    div.className = "content-card";

    div.innerHTML = `
      <strong>${escapeHTML(user.name || "Student")}</strong>
      <p>${escapeHTML(user.role || "Student")}</p>
      <button>Message</button>
    `;

    div.querySelector("button").addEventListener("click", () => {
      openChat(user);
    });

    results.appendChild(div);
  });
}

$("searchUsers").addEventListener("input", () => {
  const search = $("searchUsers").value.toLowerCase().trim();

  const filtered = allUsers.filter(user =>
    (user.name || "").toLowerCase().includes(search) ||
    (user.role || "").toLowerCase().includes(search)
  );

  renderUsers(filtered);
});

// Open Chat
function openChat(user) {
  selectedChatUser = user;

  $("chatUsers").innerHTML = `
    <strong>Chat with ${escapeHTML(user.name || "User")}</strong>
  `;

  showPage("chatSection");
  loadMessages();
}

// Load Chat Messages
function loadMessages() {
  if (!currentUser || !selectedChatUser) return;

  if (stopMessages) stopMessages();

  const roomId = [
    currentUser.uid,
    selectedChatUser.uid
  ].sort().join("_");

  const messagesQuery = query(
    collection(db, "chats", roomId, "messages"),
    orderBy("createdAt", "asc")
  );

  stopMessages = onSnapshot(messagesQuery, snapshot => {
    const box = $("chatMessages");
    box.innerHTML = "";

    snapshot.forEach(messageDoc => {
      const message = messageDoc.data();
      const div = document.createElement("div");

      div.className = "post";
      div.innerHTML = `
        <strong>${message.senderId === currentUser.uid ? "You" : escapeHTML(selectedChatUser.name || "User")}</strong>
        <p>${escapeHTML(message.text || "")}</p>
      `;

      box.appendChild(div);
    });

    box.scrollTop = box.scrollHeight;
  }, error => {
    console.error(error);
    $("chatMessages").textContent = getErrorMessage(error);
  });
}

// Send Chat Message
$("sendMessage").addEventListener("click", async () => {
  if (!currentUser || !selectedChatUser) {
    alert("पहले Explore में जाकर किसी User को चुनें।");
    return;
  }

  const text = $("messageText").value.trim();

  if (!text) return;

  const roomId = [
    currentUser.uid,
    selectedChatUser.uid
  ].sort().join("_");

  try {
    await addDoc(
      collection(db, "chats", roomId, "messages"),
      {
        senderId: currentUser.uid,
        receiverId: selectedChatUser.uid,
        text,
        createdAt: serverTimestamp()
      }
    );

    $("messageText").value = "";
  } catch (error) {
    console.error(error);
    alert(getErrorMessage(error));
  }
});

// Logout
$("logoutButton").addEventListener("click", async () => {
  try {
    if (stopPosts) stopPosts();
    if (stopMessages) stopMessages();

    await signOut(auth);
    selectedChatUser = null;
  } catch (error) {
    alert(getErrorMessage(error));
  }
});

// Firebase Authentication State
onAuthStateChanged(auth, async user => {
  currentUser = user;

  if (user) {
    $("authArea").style.display = "none";
    $("appArea").style.display = "block";

    try {
      await loadProfile(user);
      loadPosts();
      await loadUsers();
      showPage("homeSection");
    } catch (error) {
      console.error(error);
      alert("डेटा लोड नहीं हुआ: " + getErrorMessage(error));
    }
  } else {
    $("authArea").style.display = "block";
    $("appArea").style.display = "none";
    $("signupSection").style.display = "block";
    $("loginSection").style.display = "none";
    showMessage("");
  }
});
