import api from "../lib/api";

const fetchUser = async (): Promise<UserProfileI> => {
  const response = await api.get<apiResponse<UserProfileI>>("/user/me");
  if (response.data.status !== 200) {
    throw new Error(
      response.data.message || "There was a problem while fetching user data",
    );
  }
  return response.data.data;
};

export type UpdateUserPayload = {
  displayName?: string;
  username?: string;
  avatar?: File | null;
};

const updateUser = async (
  payload: UpdateUserPayload,
): Promise<UserProfileI> => {
  const formData = new FormData();

  if (payload.displayName !== undefined) {
    formData.append("displayName", payload.displayName);
  }
  if (payload.username !== undefined) {
    formData.append("username", payload.username);
  }
  if (payload.avatar) {
    formData.append("avatar", payload.avatar);
  }

  const response = await api.put<apiResponse<UserProfileI>>(
    "/user/update",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to update profile");
  }
  return response.data.data;
};

// ── Account security: change password / change email ────────────────────────
// Flow (backend src/routes/user.routes.ts):
//   1. POST /user/check-password  → verifies the current password
//   2. POST /auth/request-otp     → OTP sent by email (query: ?purpose=)
//      • "edit-password"          → OTP to the CURRENT email
//      • "change-email"           → OTP to the NEW email (body: { email })
//   3. PUT  /user/change-password / PUT /user/change-email ( otp + new value)
// Both change endpoints rotate the refresh token (other devices get logged
// out) and return a fresh access token.

export type CheckPasswordPayload = {
  currentPassword: string;
};

export type RequestOtpPayload = {
  identifier: string;
  purpose: "verify-email" | "set-password" | "edit-password" | "change-email";
  /** Only used for change-email: the NEW email the OTP should go to. */
  email?: string;
};

export type ChangeSecurityPayloadPassword = {
  newPassword: string;
  otp: string;
};

export type ChangeSecurityPayloadEmail = {
  newEmail: string;
  otp: string;
};

/** Both change endpoints answer with a fresh session + updated user. */
export type ChangeSecurityResponse = {
  user: UserProfileI;
  accessToken: string;
};

const checkPassword = async (password: CheckPasswordPayload): Promise<void> => {
  const response = await api.post<apiResponse<boolean>>(
    "/user/check-password",
    password,
  );
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Password verification failed");
  }
};

const requestOtp = async (payload: RequestOtpPayload): Promise<void> => {
  const { identifier, purpose, email } = payload;
  const response = await api.post<apiResponse<null>>(
    "/auth/request-otp",
    // `email` is undefined except for change-email, where the OTP must go
    // to the NEW address, not the one on the account.
    { identifier, email },
    // Purpose lives in the query string on the backend (sendOtpSchema.query).
    { params: { purpose } },
  );
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to send OTP");
  }
};

const changePassword = async (
  payload: ChangeSecurityPayloadPassword,
): Promise<ChangeSecurityResponse> => {
  const response = await api.put<apiResponse<ChangeSecurityResponse>>(
    "/user/change-password",
    payload,
  );
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to change password");
  }
  return response.data.data;
};

const changeEmail = async (
  payload: ChangeSecurityPayloadEmail,
): Promise<ChangeSecurityResponse> => {
  const response = await api.put<apiResponse<ChangeSecurityResponse>>(
    "/user/change-email",
    payload,
  );
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to change email");
  }
  return response.data.data;
};

export {
  fetchUser,
  updateUser,
  checkPassword,
  requestOtp,
  changePassword,
  changeEmail,
};
