"use client";
import { useRef, useState, useEffect } from "react";
import {
  useForm,
  Controller,
  SubmitHandler,
  useFormState,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import {
  X,
  ShieldCheck,
  KeyRound,
  AtSign,
  Loader2,
  Eye,
  EyeOff,
  MailCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { fadeInPanel, fadeOutPanel } from "@/lib/animations";
import { showToast } from "@/hooks/useToast";
import getApiErrorMessage from "@/utils/getApiErrorMessage";
import { useAppDispatch } from "@/store/hook";
import { setAccessToken, setUserData } from "@/reduxSlices/auth.slice";
import {
  checkPasswordSchema,
  changeEmailSchema,
  CheckPasswordPayload,
} from "@/lib/schemas/user.schema";
import {
  checkPassword,
  requestOtp,
  changePassword,
  changeEmail,
} from "@/services/user.services";

interface SecurityModalProps {
  /** Which account property is being changed. */
  type: "password" | "email";
  account: UserProfileI;
  onClose: () => void;
}

type ChangePasswordFormValues = {
  newPassword: string;
  confirmPassword: string;
  otp: string;
};
type ChangeEmailFormValues = z.infer<typeof changeEmailSchema>;

// confirmPassword is client-side only (the backend takes just newPassword).
const passwordWithConfirmSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters long")
      .max(50, "Password must be less than or equal to 50 characters"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
    otp: z.coerce
      .string()
      .trim()
      .length(6, "Otp must be combination of 6 numbers"),
  })
  .refine((v) => v.confirmPassword === v.newPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match",
  });

const inputClass =
  "rounded-xl bg-white/5 border-white/10 text-white placeholder-white/20 focus-visible:ring-purple-400/50";

export default function SecurityModal({
  type,
  account,
  onClose,
}: SecurityModalProps) {
  const dispatch = useAppDispatch();
  const panelRef = useRef<HTMLDivElement>(null);

  const isPasswordFlow = type === "password";

  // "verify" → user's current password; "form" → new value + OTP.
  const [step, setStep] = useState<"verify" | "form">("verify");
  const [otpSent, setOtpSent] = useState(false);
  // The exact address the last OTP was sent to. If the user edits the email
  // field afterwards, the OTP sitting in the old inbox no longer proves
  // ownership of the new text, so the flow restarts (see onNewEmailInput).
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  // Seconds until the "Resend" link re-enables (mirrors the backend's
  // 1-minute send throttle so the button doesn't trigger a 429).
  const [resendIn, setResendIn] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Discount-blur on mobile (project-wide mobile-no-blur pattern).
  const backdropClass =
    "fixed inset-0 bg-black/50 backdrop-blur-sm z-110 mobile-no-blur";
  const panelClass =
    "fixed bottom-0 left-0 right-0 w-full max-w-md mx-auto bg-gradient-to-tr from-purple-900/95 via-purple-800/95 to-purple-700/95 border-t border-white/10 rounded-t-2xl shadow-[0_-8px_30px_rgba(0,0,0,0.4)] text-white z-120 py-4 px-4 md:py-6 md:px-6 md:bottom-6 md:rounded-2xl gpu-hint";

  useEffect(() => {
    if (panelRef.current) fadeInPanel(panelRef.current);
  }, []);

  const handleClose = () => {
    if (!panelRef.current) {
      onClose();
      return;
    }
    fadeOutPanel(panelRef.current, onClose);
  };

  // OTP resend cooldown: one tick per second via a self-chaining timeout
  // (avoids re-creating intervals and keeps deps lint-clean).
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  // ── Step 1: verify the current password ──────────────────────────────────
  const verifyForm = useForm<CheckPasswordPayload>({
    resolver: zodResolver(checkPasswordSchema),
    defaultValues: { currentPassword: "" },
  });
  const verifyState = useFormState({ control: verifyForm.control });

  const onVerifySubmit: SubmitHandler<CheckPasswordPayload> = async (
    values,
  ) => {
    try {
      await checkPassword({ currentPassword: values.currentPassword });
      // While the user fills in the form, the OTP is already on its way —
      // for the password flow it goes to the current email, so it can be
      // sent immediately (email flow sends once a new address is typed).
      if (isPasswordFlow) {
        sendOtp();
      }
      setStep("form");
    } catch (err) {
      const message = getApiErrorMessage(err, "Password verification failed");
      if (message) {
        showToast({ message, type: "error" });
      }
      verifyForm.reset({ currentPassword: "" });
    }
  };

  // ── OTP send / resend ────────────────────────────────────────────────────
  // change-email watches this form; the send button is disabled until the
  // typed address is valid, so the OTP always travels to a working email.
  const emailForm = useForm<ChangeEmailFormValues>({
    resolver: zodResolver(changeEmailSchema),
    mode: "onChange",
    defaultValues: { newEmail: "", otp: "" },
  });
  const newEmail = emailForm.watch("newEmail");
  // NOTE: validating with emailForm.formState.isValid here would deadlock the
  // flow — changeEmailSchema also requires a 6-digit otp, but the OTP field
  // only renders after the OTP is sent. So validate the email field alone.
  const newEmailIsValid =
    changeEmailSchema.shape.newEmail.safeParse(newEmail ?? "").success;

  const sendOtp = async () => {
    if (sendingOtp || resendIn > 0) return;
    const purpose = isPasswordFlow ? "edit-password" : "change-email";
    const draftEmail = emailForm.getValues("newEmail");
    if (!isPasswordFlow && (!draftEmail || !newEmailIsValid)) {
      showToast({
        message: "Enter a valid new email first — the OTP goes there",
        type: "info",
      });
      return;
    }
    setSendingOtp(true);
    try {
      await requestOtp({
        identifier: account.email,
        purpose,
        // change-email only: the OTP must land in the NEW inbox.
        email: isPasswordFlow ? undefined : draftEmail,
      });
      setOtpSent(true);
      setOtpSentTo(draftEmail);
      setResendIn(60);
      showToast({
        message: isPasswordFlow
          ? `OTP sent to ${account.email}`
          : `OTP sent to ${draftEmail}`,
        type: "success",
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Failed to send OTP");
      if (message) showToast({ message, type: "error" });
    } finally {
      setSendingOtp(false);
    }
  };

  // ── Step 2: commit the change ────────────────────────────────────────────
  const passwordForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(passwordWithConfirmSchema),
    defaultValues: { newPassword: "", confirmPassword: "", otp: "" },
  });
  const newPassword = passwordForm.watch("newPassword");
  const passwordOtp = passwordForm.watch("otp");

  const emailSubmitState = useFormState({ control: emailForm.control });
  const emailOtp = emailForm.watch("otp");

  // Shared row: resend link + a "Clear" escape hatch. input-otp deletes only
  // through native keyboard events on its hidden input, which some mobile
  // keyboards / DevTools emulation choke on — this guarantees a way back.
  const otpActionsRow = (
    resendNode: React.ReactNode,
    onClear: () => void,
    hasValue: boolean,
  ) => (
    <div className="flex items-center justify-between w-full">
      {resendNode}
      {hasValue && (
        <button
          type="button"
          onClick={onClear}
          className="text-sm text-purple-300/70 underline underline-offset-4 hover:text-white cursor-pointer"
        >
          Clear
        </button>
      )}
    </div>
  );

  const onPasswordSubmit: SubmitHandler<ChangePasswordFormValues> = async ({
    newPassword,
    otp,
  }) => {
    try {
      const { user, accessToken } = await changePassword({
        newPassword,
        otp,
      });
      // Tokens rotate on password change — swap them in the store so this
      // device keeps its session and every other device gets logged out.
      dispatch(setUserData(user));
      dispatch(setAccessToken(accessToken));
      showToast({
        message: "Password changed successfully",
        type: "success",
      });
      handleClose();
    } catch (err) {
      const message = getApiErrorMessage(err, "Failed to change password");
      if (message) {
        showToast({ message, type: "error" });
      }
    }
  };

  const onEmailSubmit: SubmitHandler<ChangeEmailFormValues> = async (
    values,
  ) => {
    try {
      const { user, accessToken } = await changeEmail(values);
      dispatch(setUserData(user));
      dispatch(setAccessToken(accessToken));
      showToast({
        message: `Email changed to ${values.newEmail}`,
        type: "success",
      });
      handleClose();
    } catch (err) {
      const message = getApiErrorMessage(err, "Failed to change email");
      if (message) showToast({ message, type: "error" });
    }
  };

  const title = isPasswordFlow ? "Change Password" : "Change Email";
  const Icon = isPasswordFlow ? KeyRound : AtSign;
  const { isSubmitting: submittingPassword } = passwordForm.formState;
  const isError = passwordForm.formState.errors;

  return (
    <>
      <div onClick={handleClose} className={backdropClass} aria-hidden="true" />
      <div
        ref={panelRef}
        style={{ transform: "translateY(100%)", opacity: 0 }}
        className={panelClass}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {/* Drag handle (mobile affordance) */}
        <div className="flex justify-center mb-3 md:hidden">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5 text-purple-200" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-purple-200/70 tracking-[0.2em] uppercase font-medium">
                Account Security
              </span>
              <h2 className="text-base font-bold text-white leading-tight">
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <hr className="border-white/10 mb-4" />

        {step === "verify" ? (
          /* ─────────────────── STEP 1 — verify current password ─────────── */
          <form
            onSubmit={verifyForm.handleSubmit(onVerifySubmit)}
            noValidate
            className="flex flex-col gap-4"
          >
            <div className="flex items-start gap-3 rounded-xl bg-white/5 border border-white/10 p-3">
              <ShieldCheck className="w-5 h-5 text-purple-300 shrink-0 mt-0.5" />
              <p className="text-xs text-purple-100/80 leading-relaxed">
                First, confirm it&apos;s really you. Enter your{" "}
                <span className="font-semibold text-white">
                  current password
                </span>{" "}
                to continue.
              </p>
            </div>

            <Field>
              <FieldLabel htmlFor="currentPassword" className="text-purple-200">
                Current Password
              </FieldLabel>
              <div className="relative">
                <Input
                  id="currentPassword"
                  type={showPassword ? "text" : "password"}
                  placeholder="Your current password"
                  autoComplete="current-password"
                  maxLength={50}
                  className={`${inputClass} pr-11`}
                  {...verifyForm.register("currentPassword")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-purple-200/70 hover:text-white transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {verifyState.errors.currentPassword && (
                <p className="text-sm text-red-400">
                  {verifyState.errors.currentPassword.message}
                </p>
              )}
            </Field>

            <Button
              type="submit"
              className="w-full rounded-xl bg-white text-purple-900 font-bold hover:bg-purple-100"
              disabled={verifyState.isSubmitting}
            >
              {verifyState.isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Verifying...
                </>
              ) : (
                "Verify Password"
              )}
            </Button>
          </form>
        ) : isPasswordFlow ? (
          /* ─────────────── STEP 2a — new password + OTP ─────────────────── */
          <form
            onSubmit={passwordForm.handleSubmit(onPasswordSubmit)}
            noValidate
            className="flex flex-col gap-4"
          >
            <div className="flex items-start gap-3 rounded-xl bg-white/5 border border-white/10 p-3">
              <MailCheck className="w-5 h-5 text-purple-300 shrink-0 mt-0.5" />
              <p className="text-xs text-purple-100/80 leading-relaxed">
                An OTP was just sent to{" "}
                <span className="font-semibold text-white break-all">
                  {account.email}
                </span>
                . Enter it below to confirm the change.
              </p>
            </div>

            <Field>
              <FieldLabel htmlFor="newPassword" className="text-purple-200">
                New Password
              </FieldLabel>
              <div className="relative">
                <Input
                  id="newPassword"
                  type="password"
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  maxLength={50}
                  className={inputClass}
                  {...passwordForm.register("newPassword")}
                />
              </div>
              {isError.newPassword && (
                <p className="text-sm text-red-400">
                  {isError.newPassword.message}
                </p>
              )}
              {newPassword && newPassword.length < 8 && !isError.newPassword && (
                <FieldDescription className="text-purple-200/70">
                  {8 - newPassword.length} more character
                  {8 - newPassword.length === 1 ? "" : "s"} to go…
                </FieldDescription>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="confirmPassword" className="text-purple-200">
                Confirm New Password
              </FieldLabel>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirm ? "text" : "password"}
                  placeholder="Re-type the new password"
                  autoComplete="new-password"
                  maxLength={50}
                  className={`${inputClass} pr-11`}
                  {...passwordForm.register("confirmPassword")}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((s) => !s)}
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-purple-200/70 hover:text-white transition-colors cursor-pointer"
                >
                  {showConfirm ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {isError.confirmPassword && (
                <p className="text-sm text-red-400">
                  {isError.confirmPassword.message}
                </p>
              )}
            </Field>

            {/* OTP — shared slot row sized for touch */}
            <Field>
              <FieldLabel htmlFor="otp" className="text-purple-200">
                Enter OTP
              </FieldLabel>
              <Controller
                name="otp"
                control={passwordForm.control}
                render={({ field }) => (
                  <InputOTP
                    id="otp"
                    maxLength={6}
                    value={field.value}
                    onChange={field.onChange}
                    pattern={REGEXP_ONLY_DIGITS}
                    containerClassName="justify-center"
                  >
                    <InputOTPGroup className="gap-2">
                      {[...Array(6)].map((_, i) => (
                        <InputOTPSlot
                          key={i}
                          index={i}
                          className="rounded-lg border-white/15 bg-white/5 text-white data-[active=true]:border-purple-400 data-[active=true]:ring-purple-400/40 md:w-10"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                )}
              />
              {isError.otp && (
                <p className="text-sm text-red-400 self-start">
                  {isError.otp.message}
                </p>
              )}
              {otpActionsRow(
                <button
                  type="button"
                  onClick={sendOtp}
                  disabled={sendingOtp || resendIn > 0}
                  className="text-sm text-purple-300 underline underline-offset-4 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {sendingOtp
                    ? "Sending..."
                    : resendIn > 0
                      ? `Resend OTP in ${resendIn}s`
                      : otpSent
                        ? "Didn't receive it? Resend"
                        : "Resend OTP"}
                </button>,
                () => passwordForm.setValue("otp", ""),
                !!passwordOtp,
              )}
            </Field>

            <Button
              type="submit"
              className="w-full rounded-xl bg-white text-purple-900 font-bold hover:bg-purple-100"
              disabled={submittingPassword}
            >
              {submittingPassword ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Changing...
                </>
              ) : (
                "Change Password"
              )}
            </Button>
          </form>
        ) : (
          /* ─────────────── STEP 2b — new email + OTP ────────────────────── */
          <form
            onSubmit={emailForm.handleSubmit(onEmailSubmit)}
            noValidate
            className="flex flex-col gap-4"
          >
            <Field>
              <FieldLabel htmlFor="newEmail" className="text-purple-200">
                New Email
              </FieldLabel>
              <Input
                id="newEmail"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="your.new@email.com"
                className={inputClass}
                {...emailForm.register("newEmail", {
                  onChange: (e) => {
                    // Edited after the OTP was sent? The code in the old
                    // inbox doesn't prove ownership of this new text —
                    // restart the flow so a fresh OTP goes out.
                    if (otpSent && e.target.value !== otpSentTo) {
                      setOtpSent(false);
                      setOtpSentTo(null);
                      emailForm.setValue("otp", "");
                    }
                  },
                })}
              />
              {emailForm.formState.errors.newEmail ? (
                <p className="text-sm text-red-400">
                  {emailForm.formState.errors.newEmail.message}
                </p>
              ) : (
                <FieldDescription className="text-purple-200/70">
                  The OTP will be sent to this address to prove you own it.
                </FieldDescription>
              )}
            </Field>

            {!otpSent ? (
              // Nothing sent yet — the whole point: the OTP must travel to the
              // new inbox, which only exists once the address is valid.
              <Button
                type="button"
                onClick={sendOtp}
                disabled={sendingOtp || !newEmailIsValid}
                className="w-full rounded-xl bg-white text-purple-900 font-bold hover:bg-purple-100 disabled:opacity-40"
              >
                {sendingOtp ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Sending...
                  </>
                ) : (
                  "Send OTP to new email"
                )}
              </Button>
            ) : (
              <>
                <div className="flex items-start gap-3 rounded-xl bg-white/5 border border-white/10 p-3">
                  <MailCheck className="w-5 h-5 text-purple-300 shrink-0 mt-0.5" />
                  <p className="text-xs text-purple-100/80 leading-relaxed break-all">
                    OTP sent to{" "}
                    <span className="font-semibold text-white">
                      {otpSentTo}
                    </span>
                    . Open the inbox there and enter the code below.
                  </p>
                </div>

                <Field>
                  <FieldLabel htmlFor="newEmailOtp" className="text-purple-200">
                    Enter OTP
                  </FieldLabel>
                  <Controller
                    name="otp"
                    control={emailForm.control}
                    render={({ field }) => (
                      <InputOTP
                        id="newEmailOtp"
                        maxLength={6}
                        value={field.value}
                        onChange={field.onChange}
                        pattern={REGEXP_ONLY_DIGITS}
                        containerClassName="justify-center"
                      >
                        <InputOTPGroup className="gap-2">
                          {[...Array(6)].map((_, i) => (
                            <InputOTPSlot
                              key={i}
                              index={i}
                              className="rounded-lg border-white/15 bg-white/5 text-white data-[active=true]:border-purple-400 data-[active=true]:ring-purple-400/40 md:w-10"
                            />
                          ))}
                        </InputOTPGroup>
                      </InputOTP>
                    )}
                  />
                  {emailForm.formState.errors.otp && (
                    <p className="text-sm text-red-400 self-start">
                      {emailForm.formState.errors.otp.message}
                    </p>
                  )}
              {otpActionsRow(
                <button
                  type="button"
                  onClick={sendOtp}
                  disabled={sendingOtp || resendIn > 0}
                  className="text-sm text-purple-300 underline underline-offset-4 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {sendingOtp
                    ? "Sending..."
                    : resendIn > 0
                      ? `Resend OTP in ${resendIn}s`
                      : "Didn't receive it? Resend"}
                </button>,
                () => emailForm.setValue("otp", ""),
                !!emailOtp,
              )}
            </Field>

                <Button
                  type="submit"
                  className="w-full rounded-xl bg-white text-purple-900 font-bold hover:bg-purple-100"
                  disabled={emailSubmitState.isSubmitting}
                >
                  {emailSubmitState.isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Changing...
                    </>
                  ) : (
                    "Change Email"
                  )}
                </Button>
              </>
            )}
          </form>
        )}
      </div>
    </>
  );
}
