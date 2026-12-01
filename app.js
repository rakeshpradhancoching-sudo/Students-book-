
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";

import {
  getAuth, GoogleAuthProvider, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signInWithPopup,
  signInWithRedirect, getRedirectResult, onAuthStateChanged,
  signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import {
  getFirestore, doc, setDoc, getDoc, collection, addDoc,
  getDocs, query, orderBy, onSnapshot, updateDoc,
  arrayUnion, arrayRemove, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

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
let selectedChatUser = null;
let stopPosts = null;
let stopMessages = null;
let usersCache = [];

const $ = id => document.getElementById(id);

function message(text) {
  $("authMessage").textContent = text;
  if (text) setTimeout(() => {
    if ($("authMessage").textContent === text) {
      $("authMessage").textContent = "";
    }
  }, 5000);
}

function safe(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#039;"
  })[c]);
}

// Switch Login and Signup
$("showLogin").onclick = () => {
  $("signupSection").classList.add("hidden");
  $("loginSection").classList.remove("hidden");
  message("");
};

$("showSignup").onclick = () => {
  $("loginSection").classList.add("hidden");
  $("signupSection").classList.remove("hidden");
  message("");
};

// Email Signup
$("signupForm").addEventListener("submit", async event => {
  event.preventDefault();

  const name = $("signupName").value.trim();
  const email = $("signupEmail").value.trim();
  const password = $("signupPassword").value;
  const role = $("signupRole").value;

  if (!name) return message("अपना नाम लिखें।");

  try {
    const result = await createUserWithEmailAndPassword(
      auth, email, password
    );

    await updateProfile(result.user, { displayName: name });

    await setDoc(doc(db, "users", result.user.uid), {
      uid: result.user.uid,
      name,
      email,
      role,
      bio: "",
      photo: "",
      createdAt: serverTimestamp()
    });

    message("अकाउंट बन गया!");
  } catch (error) {
    message("Signup Error: " + error.message);
  }
});

// Email Login
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  try {
    await signInWithEmailAndPassword(
      auth,
      $("loginEmail").value.trim(),
      $("loginPassword").value
    );
    message("Login सफल!");
  } catch (error) {
    message("Login Error: " + error.message);
  }
});

// Google Login / Signup
async function googleLogin() {
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    if (
      error.code === "auth/popup-blocked" ||
      error.code === "auth/popup-closed-by-user" ||
      error.code === "auth/cancelled-popup-request"
    ) {
      try {
        await signInWithRedirect(auth, provider);
      } catch (e) {
        message(e.message);
      }
    } else {
      message(error.message);
    }
  }
}

$("googleLogin").onclick = googleLogin;
$("googleSignup").onclick = googleLogin;

getRedirectResult(auth).catch(error => message(error.message));

// Logout
$("logoutButton").onclick = async () => {
  try {
    await signOut(auth);
    location.reload();
  } catch (error) {
    message(error.message);
  }
};

// Authentication state
onAuthStateChanged(auth, async user => {
  currentUser = user;

  if (!user) {
    $("authArea").classList.remove("hidden");
    $("appArea").classList.add("hidden");
    if (stopPosts) stopPosts();
    if (stopMessages) stopMessages();
    return;
  }

  try {
    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        name: user.displayName || "Student",
        email: user.email || "",
        role: $("signupRole")?.value || "Student",
        photo: user.photoURL || "",
        bio: "",
        createdAt: serverTimestamp()
      });
    }

    $("authArea").classList.add("hidden");
    $("appArea").classList.remove("hidden");

    await loadProfile();
    loadPosts();
    await loadUsers();

  } catch (error) {
    message("डेटा लोड Error: " + error.message);
  }
});

// Profile
async function loadProfile() {
  const snap = await getDoc(doc(db, "users", currentUser.uid));
  if (!snap.exists()) return;

  const data = snap.data();

  $("profileName").value = data.name || "";
  $("profileBio").value = data.bio || "";

  $("profileDetails").innerHTML = `
    <div style="text-align:center">
      ${data.photo ? `<img src="${safe(data.photo)}" style="width:100px;height:100px;border-radius:50%;object-fit:cover">` : ""}
      <h3>${safe(data.name)}</h3>
      <p>${safe(data.role)}</p>
      <p>${safe(data.bio)}</p>
      <p>${safe(data.email)}</p>
    </div>
  `;
}

$("saveProfile").onclick = async () => {
  if (!currentUser) return;

  const name = $("profileName").value.trim();
  const bio = $("profileBio").value.trim();

  if (!name) return message("नाम लिखें।");

  try {
    await setDoc(doc(db, "users", currentUser.uid), {
      name, bio
    }, { merge: true });

    await updateProfile(currentUser, { displayName: name });
    await loadProfile();
    message("Profile Save हो गई!");
    await loadUsers();
  } catch (error) {
    message("Profile Error: " + error.message);
  }
};

// Create Post
$("createPostButton").onclick = async () => {
  if (!currentUser) return message("पहले Login करें।");

  const text = $("postText").value.trim();
  if (!text) return message("कुछ लिखकर पोस्ट करें।");

  try {
    const profile = await getDoc(doc(db, "users", currentUser.uid));
    const data = profile.data() || {};

    await addDoc(collection(db, "posts"), {
      text,
      userId: currentUser.uid,
      userName: data.name || currentUser.displayName || "User",
      likes: [],
      createdAt: serverTimestamp()
    });

    $("postText").value = "";
    message("पोस्ट सफलतापूर्वक हो गई!");
  } catch (error) {
    message("Post Error: " + error.message);
  }
};

// Load Feed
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
      feed.textContent = "अभी कोई पोस्ट नहीं है।";
      return;
    }

    snapshot.forEach(postDoc => {
      const post = postDoc.data();
      const id = postDoc.id;
      const liked = (post.likes || []).includes(currentUser.uid);

      const card = document.createElement("div");
      card.className = "feed-post";

      const title = document.createElement("h3");
      title.textContent = post.userName || "User";

      const content = document.createElement("p");
      content.textContent = post.text || "";

      const like = document.createElement("button");
      like.textContent = liked ? "❤️ Liked" : "🤍 Like";
      like.onclick = () => toggleLike(id, liked);

      const share = document.createElement("button");
      share.textContent = "↗️ Share";
      share.style.background = "#16834a";
      share.onclick = () => sharePost(id, post);

      const commentInput = document.createElement("input");
      commentInput.placeholder = "Comment लिखें";

      const commentButton = document.createElement("button");
      commentButton.textContent = "Comment";
      commentButton.onclick = async () => {
        const text = commentInput.value.trim();
        if (!text) return;

        try {
          const profile = await getDoc(doc(db, "users", currentUser.uid));
          await addDoc(collection(db, "posts", id, "comments"), {
            text,
            userId: currentUser.uid,
            userName: profile.data()?.name || "User",
            createdAt: serverTimestamp()
          });
          commentInput.value = "";
          loadComments(id, comments);
        } catch (error) {
          message(error.message);
        }
      };

      const comments = document.createElement("div");

      card.append(title, content, like, share, commentInput, commentButton, comments);
      feed.append(card);
      loadComments(id, comments);
    });
  }, error => message("Feed Error: " + error.message));
}

// Likes
async function toggleLike(id, liked) {
  try {
    await updateDoc(doc(db, "posts", id), {
      likes: liked
        ? arrayRemove(currentUser.uid)
        : arrayUnion(currentUser.uid)
    });
  } catch (error) {
    message("Like Error: " + error.message);
  }
}

// Comments
async function loadComments(id, area) {
  try {
    const snap = await getDocs(collection(db, "posts", id, "comments"));
    area.innerHTML = "<h4>Comments</h4>";

    snap.forEach(item => {
      const p = document.createElement("p");
      p.textContent = (item.data().userName || "User") + ": " + item.data().text;
      area.append(p);
    });
  } catch (error) {
    console.error(error);
  }
}

// Share Post
async function sharePost(id, post) {
  const url = location.origin + location.pathname + "#post-" + id;
  const shareData = {
    title: "Students Book",
    text: (post.userName || "User") + " की पोस्ट: " + post.text,
    url
  };

  try {
    if (navigator.share) {
      await navigator.share(shareData);
    } else {
      await navigator.clipboard.writeText(
        shareData.text + " " + url
      );
      message("Post का लिंक Copy हो गया!");
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      message("Share नहीं हो पाया: " + error.message);
    }
  }
}

// Find Users
async function loadUsers() {
  const snap = await getDocs(collection(db, "users"));
  usersCache = snap.docs
    .filter(item => item.id !== currentUser.uid)
    .map(item => ({ uid: item.id, ...item.data() }));

  showUsers(usersCache);
}

function showUsers(users) {
  const area = $("searchResults");
  const chats = $("chatUsers");

  area.innerHTML = "";
  chats.innerHTML = "";

  if (!users.length) {
    area.textContent = "कोई दूसरा User अभी नहीं मिला।";
    chats.textContent = "Chat करने के लिए दूसरे Users का इंतजार करें।";
    return;
  }

  users.forEach(user => {
    const button = document.createElement("button");
    button.textContent = (user.name || "User") + " · " + (user.role || "Student");
    button.onclick = () => openChat(user);
    area.append(button);

    const chatButton = button.cloneNode(true);
    chatButton.onclick = () => openChat(user);
    chats.append(chatButton);
  });
}

$("searchUsers").addEventListener("input", () => {
  const term = $("searchUsers").value.toLowerCase().trim();
  showUsers(usersCache.filter(user =>
    (user.name || "").toLowerCase().includes(term)
  ));
});

// Open Private Chat
async function openChat(user) {
  selectedChatUser = user;

  $("chatMessages").innerHTML =
    "<h3>Chat with " + safe(user.name) + "</h3><div id='messageList'></div>";

  if (stopMessages) stopMessages();

  const roomId = [currentUser.uid, user.uid].sort().join("_");
  const ref = collection(db, "chats", roomId, "messages");
  const q = query(ref, orderBy("createdAt", "asc"));

  stopMessages = onSnapshot(q, snapshot => {
    const list = $("messageList");
    if (!list) return;
    list.innerHTML = "";

    snapshot.forEach(item => {
      const data = item.data();
      const p = document.createElement("p");
      p.textContent =
        (data.senderId === currentUser.uid ? "आप: " : user.name + ": ") +
        data.text;
      p.style.cssText = "background:#eee;padding:10px;border-radius:8px;margin:6px 0";
      list.append(p);
    });
  }, error => message("Chat Error: " + error.message));
}

// Send Message
$("sendMessage").onclick = async () => {
  if (!selectedChatUser) return message("पहले किसी User को चुनें।");

  const text = $("messageText").value.trim();
  if (!text) return;

  const roomId = [currentUser.uid, selectedChatUser.uid].sort().join("_");

  try {
    await addDoc(collection(db, "chats", roomId, "messages"), {
      text,
      senderId: currentUser.uid,
      receiverId: selectedChatUser.uid,
      createdAt: serverTimestamp()
    });

    $("messageText").value = "";
  } catch (error) {
    message("Message Error: " + error.message);
  }
};
