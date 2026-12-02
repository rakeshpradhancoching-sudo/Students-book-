
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";

import {
  getAuth, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, GoogleAuthProvider,
  signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, updateProfile, signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import {
  getFirestore, doc, setDoc, getDoc, addDoc,
  collection, query, orderBy, onSnapshot, getDocs,
  updateDoc, arrayUnion, arrayRemove, serverTimestamp,
  where
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

import {
  getDatabase, ref, onValue, onDisconnect,
  set, serverTimestamp as databaseServerTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyCZW_122Hq7Esk7vUETw5SwBkwCgQliEf8",
  authDomain: "students-book-d956b.firebaseapp.com",
  projectId: "students-book-d956b",
  storageBucket: "students-book-d956b.firebasestorage.app",
  messagingSenderId: "528811277495",
  appId: "1:528811277495:web:a7f1f9577338aa806fa132",
  measurementId: "G-KP816DPLWQ",
  databaseURL: "https://students-book-d956b-default-rtdb.asia-southeast1.firebasedatabase.app/"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const rtdb = getDatabase(app);
const googleProvider = new GoogleAuthProvider();

const $ = id => document.getElementById(id);
const page = location.pathname.split("/").pop() || "index.html";

let currentUser = null;
let selectedChatUser = null;
let stopPosts = null;
let stopMessages = null;
let stopPresence = null;
let stopUserPresence = null;
let stopNotifications = null;
let stopNotificationCount = null;
let allUsers = [];
let presenceStarted = false;

let stopCommentListeners = [];
let stopReplyListeners = [];

// COMMON FUNCTIONS

function errorText(error) {
  const messages = {
    "auth/email-already-in-use": "यह Email पहले से रजिस्टर है।",
    "auth/invalid-email": "Email सही नहीं है।",
    "auth/weak-password": "Password कम से कम 6 अक्षर का रखें।",
    "auth/invalid-credential": "Email या Password गलत है।",
    "auth/unauthorized-domain": "Firebase Authorized Domains में वेबसाइट का Domain जोड़ें।",
    "permission-denied": "Firebase Rules ने अनुमति नहीं दी।"
  };

  return messages[error.code] || error.message || "कुछ गलती हुई है।";
}

function safe(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[c]);
}

async function ensureUser(user, role = "Student") {
  const userRef = doc(db, "users", user.uid);
  const snap = await getDoc(userRef);

  if (!snap.exists()) {
    await setDoc(userRef, {
      name: user.displayName || "Student",
      email: user.email || "",
      role,
      bio: "",
      photo: "",
      schoolName: "",
      studentClass: "",
      studentAge: "",
      studentAddress: "",
      following: [],
      createdAt: serverTimestamp()
    });
  }
}

// NOTIFICATION CREATE FUNCTION

async function sendNotification(receiverId, type, extra = {}) {
  if (!currentUser || !receiverId) return;
  if (receiverId === currentUser.uid) return;

  try {
    await addDoc(collection(db, "notifications"), {
      senderId: currentUser.uid,
      senderName: currentUser.displayName || "Student",
      receiverId,
      type,
      message: extra.message || "",
      postId: extra.postId || "",
      commentId: extra.commentId || "",
      read: false,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    console.error("Notification create error:", error);
  }
}

// NOTIFICATION TEXT

function notificationText(notification) {
  const name = safe(notification.senderName || "Someone");

  const messages = {
    like: `${name} ने आपकी Post Like की।`,
    comment: `${name} ने आपकी Post पर Comment किया।`,
    reply: `${name} ने आपके Comment का Reply दिया।`,
    follow: `${name} ने आपको Follow किया।`
  };

  return messages[notification.type] || `${name} ने आपके लिए Notification भेजी।`;
}

// NOTIFICATION SYSTEM

function startNotificationCount() {
  if (!currentUser) return;

  if (stopNotificationCount) {
    stopNotificationCount();
  }

  const countQuery = query(
    collection(db, "notifications"),
    where("receiverId", "==", currentUser.uid)
  );

  stopNotificationCount = onSnapshot(countQuery, snapshot => {
    const unread = snapshot.docs.filter(item =>
      item.data().read !== true
    ).length;

    const badge = $("notificationCount");

    if (badge) {
      badge.textContent = unread;
      badge.style.display = unread > 0 ? "inline-block" : "none";
    }

    const title = $("notificationTitle");

    if (title) {
      title.textContent = unread > 0
        ? `आपकी Notifications (${unread} नई)`
        : "आपकी Notifications";
    }
  }, error => {
    console.error("Notification count error:", error);
  });
}

function loadNotifications() {
  const list = $("notificationList");
  if (!list || !currentUser) return;

  if (stopNotifications) {
    stopNotifications();
  }

  const notificationsQuery = query(
    collection(db, "notifications"),
    where("receiverId", "==", currentUser.uid),
    orderBy("createdAt", "desc")
  );

  stopNotifications = onSnapshot(notificationsQuery, snapshot => {
    list.innerHTML = "";

    if (snapshot.empty) {
      list.innerHTML = `
        <div class="empty">
          <h3>🔔 अभी कोई Notification नहीं है।</h3>
          <p>जब कोई आपको Like, Comment या Follow करेगा, यहाँ दिखाई देगा।</p>
        </div>
      `;
      return;
    }

    snapshot.forEach(notificationDoc => {
      const notification = notificationDoc.data();
      const notificationId = notificationDoc.id;

      const div = document.createElement("div");
      div.className = "notification";

      if (notification.read !== true) {
        div.classList.add("unread");
      }

      let dateText = "अभी";

      if (notification.createdAt?.toDate) {
        dateText = notification.createdAt
          .toDate()
          .toLocaleString("en-IN");
      }

      div.innerHTML = `
        <p>${notificationText(notification)}</p>
        <small>${safe(dateText)}</small>
        ${notification.read !== true
          ? '<small style="color:#833ab4;font-weight:bold"> · नई</small>'
          : ""}
      `;

      div.style.cursor = "pointer";

      div.onclick = async () => {
        try {
          if (notification.read !== true) {
            await updateDoc(
              doc(db, "notifications", notificationId),
              { read: true }
            );
          }

          if (notification.postId) {
            location.href = "home.html#post-" +
              encodeURIComponent(notification.postId);
          } else if (notification.type === "follow") {
            location.href = "explore.html";
          }
        } catch (error) {
          console.error("Notification open error:", error);
          alert(errorText(error));
        }
      };

      list.appendChild(div);
    });
  }, error => {
    console.error("Notifications error:", error);
    list.textContent = errorText(error);
  });
}

// ONLINE / OFFLINE

function startPresence(user) {
  if (presenceStarted) return;
  presenceStarted = true;

  const connectedRef = ref(rtdb, ".info/connected");
  const statusRef = ref(rtdb, "status/" + user.uid);

  stopPresence = onValue(connectedRef, async snapshot => {
    if (snapshot.val() !== true) return;

    try {
      await onDisconnect(statusRef).set({
        state: "offline",
        lastSeen: databaseServerTimestamp()
      });

      await set(statusRef, {
        state: "online",
        lastSeen: databaseServerTimestamp()
      });
    } catch (error) {
      console.error("Presence error:", error);
    }
  });
}

function watchUserPresence(uid) {
  if (stopUserPresence) {
    stopUserPresence();
    stopUserPresence = null;
  }

  const statusRef = ref(rtdb, "status/" + uid);

  stopUserPresence = onValue(statusRef, snapshot => {
    const status = snapshot.val();
    const box = $("chatUsers");
    if (!box) return;

    const name = safe(selectedChatUser?.name || "User");

    if (status?.state === "online") {
      box.innerHTML = `<strong>${name}</strong> <span style="color:green">● Online</span>`;
    } else if (status?.lastSeen) {
      const date = new Date(status.lastSeen);
      box.innerHTML = `
        <strong>${name}</strong>
        <span style="color:gray">● Offline · Last seen ${date.toLocaleString("en-IN")}</span>
      `;
    } else {
      box.innerHTML = `<strong>${name}</strong> <span style="color:gray">● Offline</span>`;
    }
  });
}

// LOGIN / SIGNUP

if (page === "index.html") {

  $("signupForm")?.addEventListener("submit", async e => {
    e.preventDefault();

    const name = $("signupName").value.trim();
    const email = $("signupEmail").value.trim();
    const password = $("signupPassword").value;
    const role = $("signupRole").value;

    try {
      $("authMessage").textContent = "Account बनाया जा रहा है...";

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
        schoolName: "",
        studentClass: "",
        studentAge: "",
        studentAddress: "",
        following: [],
        createdAt: serverTimestamp()
      }, { merge: true });

      location.href = "home.html";

    } catch (error) {
      console.error(error);
      $("authMessage").textContent = errorText(error);
    }
  });

  $("loginForm")?.addEventListener("submit", async e => {
    e.preventDefault();

    try {
      await signInWithEmailAndPassword(
        auth,
        $("loginEmail").value.trim(),
        $("loginPassword").value
      );

      location.href = "home.html";

    } catch (error) {
      console.error(error);
      $("authMessage").textContent = errorText(error);
    }
  });

  async function googleLogin() {
    try {
      await signInWithPopup(auth, googleProvider);
      location.href = "home.html";

    } catch (error) {
      console.error(error);

      if (error.code === "auth/popup-blocked") {
        await signInWithRedirect(auth, googleProvider);
      } else {
        $("authMessage").textContent = errorText(error);
      }
    }
  }

  $("googleSignup")?.addEventListener("click", googleLogin);
  $("googleLogin")?.addEventListener("click", googleLogin);

  getRedirectResult(auth).then(async result => {
    if (result?.user) {
      await ensureUser(result.user);
      location.href = "home.html";
    }
  }).catch(error => {
    console.error(error);
    $("authMessage").textContent = errorText(error);
  });
}

// AUTH CHECK

onAuthStateChanged(auth, async user => {
  currentUser = user;

  if (!user) {
    presenceStarted = false;

    if (stopPresence) stopPresence();
    if (stopUserPresence) stopUserPresence();
    if (stopNotifications) stopNotifications();
    if (stopNotificationCount) stopNotificationCount();

    if (page !== "index.html") {
      location.href = "index.html";
    }

    return;
  }

  if (page === "index.html") {
    location.href = "home.html";
    return;
  }

  try {
    await ensureUser(user);
    startPresence(user);
    startNotificationCount();

    if (page === "home.html") loadFeed();
    if (page === "explore.html") loadUsers();
    if (page === "profile.html") loadProfile();
    if (page === "chat.html") startChat();
    if (page === "notifications.html") loadNotifications();

  } catch (error) {
    console.error(error);
    alert("डेटा लोड नहीं हुआ: " + errorText(error));
  }
});

// HOME FEED + COMMENT + REPLY

function loadFeed() {
  const feed = $("feed");
  if (!feed) return;

  const postsQuery = query(
    collection(db, "posts"),
    orderBy("createdAt", "desc")
  );

  stopPosts = onSnapshot(postsQuery, snapshot => {
    feed.innerHTML = "";

    stopCommentListeners.forEach(stop => stop());
    stopReplyListeners.forEach(stop => stop());

    stopCommentListeners = [];
    stopReplyListeners = [];

    if (snapshot.empty) {
      feed.textContent = "अभी कोई पोस्ट नहीं है। पहली पोस्ट आप करें!";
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
        <strong>${safe(post.userName || "Student")}</strong>
        <small> · Students Book</small>
        <p>${safe(post.text || "")}</p>

        <div class="post-actions">
          <button class="like">
            ${liked ? "❤️ Liked" : "♡ Like"}
            (${(post.likes || []).length})
          </button>
          <button class="share">Share</button>
        </div>

        <div class="comments-section">
          <h4>💬 Comments</h4>
          <div class="comments-list">Comments लोड हो रहे हैं...</div>

          <div class="comment-input-area">
            <input class="comment-input"
              type="text"
              placeholder="अपना सवाल या जवाब लिखें...">
            <button class="send-comment">Send</button>
          </div>
        </div>
      `;

      // POST LIKE + NOTIFICATION

      div.querySelector(".like").onclick = async () => {
        try {
          await updateDoc(doc(db, "posts", id), {
            likes: liked
              ? arrayRemove(currentUser.uid)
              : arrayUnion(currentUser.uid)
          });

          if (!liked && post.userId) {
            await sendNotification(post.userId, "like", {
              message: "आपकी Post Like की।",
              postId: id
            });
          }

        } catch (error) {
          alert(errorText(error));
        }
      };

      // SHARE POST

      div.querySelector(".share").onclick = async () => {
        const url = location.origin + location.pathname + "#post-" + id;

        try {
          if (navigator.share) {
            await navigator.share({
              title: "Students Book",
              text: post.text || "",
              url
            });
          } else {
            await navigator.clipboard.writeText(url);
            alert("लिंक Copy हो गया!");
          }
        } catch (error) {
          console.log(error);
        }
      };

      // ADD COMMENT + NOTIFICATION

      const commentInput = div.querySelector(".comment-input");

      div.querySelector(".send-comment").onclick = async () => {
        const text = commentInput.value.trim();

        if (!text) {
          alert("Comment लिखें।");
          return;
        }

        try {
          await addDoc(collection(db, "posts", id, "comments"), {
            userId: currentUser.uid,
            userName: currentUser.displayName || "Student",
            text,
            likes: [],
            createdAt: serverTimestamp()
          });

          commentInput.value = "";

          if (post.userId) {
            await sendNotification(post.userId, "comment", {
              message: "आपकी Post पर Comment किया।",
              postId: id
            });
          }

        } catch (error) {
          console.error(error);
          alert("Comment नहीं हुआ: " + errorText(error));
        }
      };

      feed.appendChild(div);

      // LOAD COMMENTS

      const commentsBox = div.querySelector(".comments-list");

      const commentsQuery = query(
        collection(db, "posts", id, "comments"),
        orderBy("createdAt", "asc")
      );

      const stopComments = onSnapshot(commentsQuery, commentsSnap => {
        commentsBox.innerHTML = "";

        if (commentsSnap.empty) {
          commentsBox.textContent = "अभी कोई Comment नहीं है।";
          return;
        }

        commentsSnap.forEach(commentDoc => {
          const comment = commentDoc.data();
          const commentId = commentDoc.id;
          const commentLiked = (comment.likes || []).includes(currentUser.uid);

          const commentDiv = document.createElement("div");
          commentDiv.className = "comment-item";

          commentDiv.innerHTML = `
            <strong>${safe(comment.userName || "Student")}</strong>
            <p>${safe(comment.text || "")}</p>

            <div class="comment-actions">
              <button class="comment-like">
                ${commentLiked ? "❤️" : "♡"}
                Like (${(comment.likes || []).length})
              </button>
              <button class="reply-toggle">Reply</button>
            </div>

            <div class="comment-replies"></div>

            <div class="reply-input-area"
              style="display:none;margin-top:8px">
              <input class="reply-input"
                type="text"
                placeholder="अपना Reply लिखें..."
                style="width:75%;padding:9px;border:1px solid #ddd;border-radius:18px">

              <button class="send-reply"
                style="padding:9px;background:#833ab4;color:white;border:0;border-radius:18px">
                Send
              </button>
            </div>
          `;

          // COMMENT LIKE

          commentDiv.querySelector(".comment-like").onclick = async () => {
            try {
              await updateDoc(
                doc(db, "posts", id, "comments", commentId),
                {
                  likes: commentLiked
                    ? arrayRemove(currentUser.uid)
                    : arrayUnion(currentUser.uid)
                }
              );
            } catch (error) {
              alert("Like नहीं हुआ: " + errorText(error));
            }
          };

          // SHOW REPLY BOX

          const replyArea = commentDiv.querySelector(".reply-input-area");

          commentDiv.querySelector(".reply-toggle").onclick = () => {
            replyArea.style.display =
              replyArea.style.display === "none" ? "flex" : "none";
          };

          // SEND REPLY + NOTIFICATION

          const replyInput = commentDiv.querySelector(".reply-input");

          commentDiv.querySelector(".send-reply").onclick = async () => {
            const text = replyInput.value.trim();

            if (!text) {
              alert("Reply लिखें।");
              return;
            }

            try {
              await addDoc(
                collection(db, "posts", id, "comments", commentId, "replies"),
                {
                  userId: currentUser.uid,
                  userName: currentUser.displayName || "Student",
                  text,
                  likes: [],
                  createdAt: serverTimestamp()
                }
              );

              replyInput.value = "";
              replyArea.style.display = "none";

              if (comment.userId) {
                await sendNotification(comment.userId, "reply", {
                  message: "आपके Comment का Reply दिया।",
                  postId: id,
                  commentId
                });
              }

            } catch (error) {
              console.error(error);
              alert("Reply नहीं हुआ: " + errorText(error));
            }
          };

          commentsBox.appendChild(commentDiv);

          // LOAD REPLIES

          const repliesBox = commentDiv.querySelector(".comment-replies");

          const repliesQuery = query(
            collection(db, "posts", id, "comments", commentId, "replies"),
            orderBy("createdAt", "asc")
          );

          const stopReplies = onSnapshot(repliesQuery, repliesSnap => {
            repliesBox.innerHTML = "";

            repliesSnap.forEach(replyDoc => {
              const reply = replyDoc.data();
              const replyId = replyDoc.id;
              const replyLiked = (reply.likes || []).includes(currentUser.uid);

              const replyDiv = document.createElement("div");
              replyDiv.className = "comment-item";

              replyDiv.innerHTML = `
                <strong>${safe(reply.userName || "Student")}</strong>
                <p>${safe(reply.text || "")}</p>
                <button class="reply-like"
                  style="border:0;background:transparent;color:#833ab4;padding:5px">
                  ${replyLiked ? "❤️" : "♡"}
                  Like (${(reply.likes || []).length})
                </button>
              `;

              replyDiv.querySelector(".reply-like").onclick = async () => {
                try {
                  await updateDoc(
                    doc(
                      db, "posts", id, "comments",
                      commentId, "replies", replyId
                    ),
                    {
                      likes: replyLiked
                        ? arrayRemove(currentUser.uid)
                        : arrayUnion(currentUser.uid)
                    }
                  );
                } catch (error) {
                  alert("Reply Like नहीं हुआ: " + errorText(error));
                }
              };

              repliesBox.appendChild(replyDiv);
            });
          }, error => {
            console.error("Replies error:", error);
            repliesBox.textContent = errorText(error);
          });

          stopReplyListeners.push(stopReplies);
        });
      }, error => {
        console.error("Comments error:", error);
        commentsBox.textContent = errorText(error);
      });

      stopCommentListeners.push(stopComments);
    });

  }, error => {
    console.error(error);
    feed.textContent = errorText(error);
  });
}

// CREATE POST

$("createPostButton")?.addEventListener("click", async () => {
  const text = $("postText").value.trim();

  if (!text) {
    alert("कुछ लिखकर पोस्ट करें।");
    return;
  }

  if (!currentUser) return;

  try {
    await addDoc(collection(db, "posts"), {
      userId: currentUser.uid,
      userName: currentUser.displayName || "Student",
      text,
      likes: [],
      createdAt: serverTimestamp()
    });

    $("postText").value = "";

    if ($("postMessage")) {
      $("postMessage").textContent = "पोस्ट शेयर हो गई!";
    } else {
      location.href = "home.html";
    }

  } catch (error) {
    console.error(error);
    alert(errorText(error));
  }
});

// EXPLORE USERS

async function loadUsers() {
  const results = $("searchResults");
  if (!results) return;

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
    results.textContent = errorText(error);
  }
}

function renderUsers(users) {
  const results = $("searchResults");
  if (!results) return;

  results.innerHTML = "";

  if (!users.length) {
    results.textContent = "कोई दूसरा User अभी नहीं मिला।";
    return;
  }

  users.forEach(user => {
    const div = document.createElement("div");
    div.className = "user";

    div.innerHTML = `
      <strong>${safe(user.name || "Student")}</strong>
      <p>${safe(user.role || "Student")}</p>
      <button class="followUser">Follow</button>
      <button class="messageUser">Message</button>
    `;

    div.querySelector(".followUser").onclick = async () => {
      await toggleFollow(user.uid);

      const ownSnap = await getDoc(doc(db, "users", currentUser.uid));
      const following = ownSnap.data()?.following || [];

      div.querySelector(".followUser").textContent =
        following.includes(user.uid) ? "Following" : "Follow";
    };

    div.querySelector(".messageUser").onclick = () => {
      localStorage.setItem("studentsBookChatUser", JSON.stringify({
        uid: user.uid,
        name: user.name || "Student"
      }));

      location.href = "chat.html";
    };

    results.appendChild(div);
  });
}

$("searchUsers")?.addEventListener("input", () => {
  const term = $("searchUsers").value.toLowerCase().trim();

  renderUsers(allUsers.filter(user =>
    (user.name || "").toLowerCase().includes(term) ||
    (user.role || "").toLowerCase().includes(term)
  ));
});

// FOLLOW / UNFOLLOW + NOTIFICATION

async function toggleFollow(targetUid) {
  if (!currentUser || targetUid === currentUser.uid) return;

  try {
    const ownRef = doc(db, "users", currentUser.uid);
    const ownSnap = await getDoc(ownRef);
    const following = ownSnap.data()?.following || [];

    if (following.includes(targetUid)) {
      await updateDoc(ownRef, {
        following: arrayRemove(targetUid)
      });
    } else {
      await updateDoc(ownRef, {
        following: arrayUnion(targetUid)
      });

      await sendNotification(targetUid, "follow", {
        message: "आपको Follow किया।"
      });
    }

  } catch (error) {
    console.error(error);
    alert("Follow नहीं हुआ: " + errorText(error));
  }
}

// PROFILE

async function loadProfile() {
  const profileRef = doc(db, "users", currentUser.uid);
  const snap = await getDoc(profileRef);
  const profile = snap.exists() ? snap.data() : {};

  if ($("profileName")) {
    $("profileName").value = profile.name || currentUser.displayName || "";
  }

  if ($("schoolName")) {
    $("schoolName").value = profile.schoolName || "";
  }

  if ($("studentClass")) {
    $("studentClass").value = profile.studentClass || "";
  }

  if ($("studentAge")) {
    $("studentAge").value = profile.studentAge || "";
  }

  if ($("studentAddress")) {
    $("studentAddress").value = profile.studentAddress || "";
  }

  if ($("profileBio")) {
    $("profileBio").value = profile.bio || "";
  }

  if ($("profileDisplayName")) {
    $("profileDisplayName").textContent =
      profile.name || currentUser.displayName || "My Profile";
  }

  if ($("profileDisplayRole")) {
    $("profileDisplayRole").textContent = profile.role || "Student";
  }

  if ($("profilePhotoPreview") && profile.photo) {
    $("profilePhotoPreview").src = profile.photo;
  }

  if ($("profileDetails")) {
    $("profileDetails").innerHTML = `
      <p>Email: ${safe(profile.email || currentUser.email || "")}</p>
      <p>School: ${safe(profile.schoolName || "Not added")}</p>
      <p>Class: ${safe(profile.studentClass || "Not added")}</p>
      <p>Age: ${safe(profile.studentAge || "Not added")}</p>
      <p>Address: ${safe(profile.studentAddress || "Not added")}</p>
    `;
  }

  if ($("followingCount")) {
    $("followingCount").textContent =
      (profile.following || []).length;
  }

  try {
    const followersQuery = query(
      collection(db, "users"),
      where("following", "array-contains", currentUser.uid)
    );

    const followersSnap = await getDocs(followersQuery);

    if ($("followerCount")) {
      $("followerCount").textContent = followersSnap.size;
    }
  } catch (error) {
    console.error("Followers count:", error);
  }

  if ($("followButton")) {
    $("followButton").style.display = "none";
  }
}

$("saveProfile")?.addEventListener("click", async () => {
  if (!currentUser) return;

  try {
    const name = $("profileName").value.trim();

    if (!name) {
      alert("नाम लिखें।");
      return;
    }

    const schoolName = $("schoolName").value.trim();
    const studentClass = $("studentClass").value;
    const studentAge = $("studentAge").value.trim();
    const studentAddress = $("studentAddress").value.trim();
    const bio = $("profileBio").value.trim();

    await updateProfile(currentUser, {
      displayName: name
    });

    await setDoc(doc(db, "users", currentUser.uid), {
      name,
      schoolName,
      studentClass,
      studentAge,
      studentAddress,
      bio
    }, { merge: true });

    if ($("profileMessage")) {
      $("profileMessage").textContent = "Profile Save हो गई!";
    }

    await loadProfile();

  } catch (error) {
    console.error(error);
    alert("Profile Save नहीं हुई: " + errorText(error));
  }
});

// PROFILE PHOTO PREVIEW

$("profilePhotoFile")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("कृपया फोटो चुनें।");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    if ($("profilePhotoPreview")) {
      $("profilePhotoPreview").src = reader.result;
    }
  };

  reader.readAsDataURL(file);
});

// CHAT

function startChat() {
  const saved = localStorage.getItem("studentsBookChatUser");

  if (!saved) {
    $("chatUsers").textContent =
      "पहले Explore पेज पर जाकर किसी User को चुनें।";
    return;
  }

  try {
    selectedChatUser = JSON.parse(saved);

    watchUserPresence(selectedChatUser.uid);
    loadMessages();

  } catch (error) {
    console.error(error);
    $("chatUsers").textContent = "User चुनने के लिए Explore पर जाएँ।";
  }
}

function messageTick(status) {
  if (status === "read") {
    return '<span style="color:#2196f3">✓✓</span>';
  }

  if (status === "delivered") {
    return '<span style="color:gray">✓✓</span>';
  }

  return '<span style="color:gray">✓</span>';
}

async function updateMessageStatus(messageId, roomId, status) {
  try {
    await updateDoc(
      doc(db, "chats", roomId, "messages", messageId),
      { status }
    );
  } catch (error) {
    console.error("Message status error:", error);
  }
}

function loadMessages() {
  if (!selectedChatUser || !currentUser) return;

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
    if (!box) return;

    box.innerHTML = "";

    snapshot.forEach(messageDoc => {
      const message = messageDoc.data();
      const mine = message.senderId === currentUser.uid;

      const div = document.createElement("div");
      div.className = "post";

      div.innerHTML = `
        <strong>${mine ? "You" : safe(selectedChatUser.name)}</strong>
        <p>${safe(message.text || "")}</p>
        ${mine ? `<small>${messageTick(message.status)}</small>` : ""}
      `;

      box.appendChild(div);

      if (!mine && message.status === "sent") {
        updateMessageStatus(messageDoc.id, roomId, "delivered")
          .then(() => updateMessageStatus(messageDoc.id, roomId, "read"));
      } else if (!mine && message.status === "delivered") {
        updateMessageStatus(messageDoc.id, roomId, "read");
      }
    });

    box.scrollTop = box.scrollHeight;

  }, error => {
    console.error(error);
    $("chatMessages").textContent = errorText(error);
  });
}

// SEND MESSAGE

$("sendMessage")?.addEventListener("click", async () => {
  if (!currentUser) {
    alert("Login कीजिए।");
    return;
  }

  if (!selectedChatUser) {
    alert("पहले Explore में जाकर किसी User को चुनें।");
    return;
  }

  const messageInput = $("messageText");
  const text = messageInput.value.trim();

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
        status: "sent",
        createdAt: serverTimestamp()
      }
    );

    messageInput.value = "";

  } catch (error) {
    console.error(error);
    alert("Message नहीं भेजा गया: " + errorText(error));
  }
});

// LOGOUT

$("logoutButton")?.addEventListener("click", async () => {
  try {
    if (stopPosts) stopPosts();
    if (stopMessages) stopMessages();
    if (stopPresence) stopPresence();
    if (stopUserPresence) stopUserPresence();
    if (stopNotifications) stopNotifications();
    if (stopNotificationCount) stopNotificationCount();

    stopCommentListeners.forEach(stop => stop());
    stopReplyListeners.forEach(stop => stop());

    localStorage.removeItem("studentsBookChatUser");

    await signOut(auth);
    location.href = "index.html";

  } catch (error) {
    alert(errorText(error));
  }
});

// PWA SERVICE WORKER REGISTRATION

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .then(registration => {
        console.log(
          "Students Book App Ready:",
          registration.scope
        );
      })
      .catch(error => {
        console.error("Service Worker Error:", error);
      });
  });
}
