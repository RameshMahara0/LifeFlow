const loginForm = document.getElementById("patientLoginForm");
const loginError = document.getElementById("loginError");

const TAB_PATIENT_USER_KEY = "lifeflow_tab_patient_user";
const PATIENT_USER_KEY = "lifeflow_patient_user";
const LEGACY_PATIENT_KEY = "lifeflow_patient";
const STALE_USER_KEYS = ["lifeflowUser", "lifeflow_user", "currentUser", "user"];

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.classList.add("hidden");
  loginError.textContent = "";

  const identifier = document.getElementById("loginIdentifier").value.trim();
  const password = document.getElementById("loginPassword").value;

  try {
    const res = await fetch("/api/patient/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    });

    const data = await res.json();

    if (!res.ok) {
      loginError.textContent = data.message || "Invalid login credentials.";
      loginError.classList.remove("hidden");
      return;
    }

    if (data.token) {
      localStorage.setItem("lifeflow_patient_token", data.token);
      sessionStorage.setItem("lifeflow_patient_token", data.token);
    }

    const patientObj = data.patient || data.user || null;
    if (patientObj) {
      const normalizedPatient = {
        ...patientObj,
        role: patientObj.role || "patient",
      };
      const serialized = JSON.stringify(normalizedPatient);

      // Clear stale previous-user / mission keys before writing the new patient
      sessionStorage.removeItem("lifeflowActiveRequestId");
      localStorage.removeItem("lifeflowActiveRequestId");
      localStorage.removeItem("lifeflowActivePhone");
      for (const k of STALE_USER_KEYS) {
        localStorage.removeItem(k);
      }

      sessionStorage.setItem(TAB_PATIENT_USER_KEY, serialized);
      localStorage.setItem(PATIENT_USER_KEY, serialized);
      localStorage.setItem(LEGACY_PATIENT_KEY, serialized);
    }

    window.location.href = "./patient.html";
  } catch (err) {
    loginError.textContent = "Unable to connect to server. Please try again.";
    loginError.classList.remove("hidden");
  }
});