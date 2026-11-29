"use client";

import { useActionState } from "react";
import { inviteFormAction, resetPasswordFormAction, type InviteState } from "@/app/admin/actions";
import { setTeacherPassword, signInTeacher, type FormState } from "@/app/mugalim/actions-auth";

const BOX = "mt-6 rounded-2xl border border-gold/30 bg-paper p-6 shadow-sm";
const LABEL = "mt-4 block font-ui text-lg font-bold text-ink first:mt-0";
const INPUT =
  "mt-2 block min-h-11 w-full rounded-xl border border-muted/50 bg-white px-4 py-2 font-ui text-lg text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-gold px-6 py-2 font-ui text-base font-bold text-ink hover:bg-focus hover:text-paper disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

function Alert({ text }: { text: string | undefined }) {
  return text ? (
    <p role="alert" className="mt-3 font-ui text-base font-bold text-kg">
      {text}
    </p>
  ) : null;
}

/** «Мұғалімнің кіруі»: e-mail and password. */
export function TeacherLoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signInTeacher, null);
  return (
    <form action={action} className={BOX}>
      <label htmlFor="m-email" className={LABEL}>
        E-mail
      </label>
      <input id="m-email" name="email" type="email" autoComplete="email" required className={INPUT} />
      <label htmlFor="m-password" className={LABEL}>
        Құпия сөз
      </label>
      <input
        id="m-password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        className={INPUT}
      />
      <Alert text={state?.error} />
      <div className="mt-5 flex gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>
          Кіру
        </button>
      </div>
    </form>
  );
}

/** New password after the invite link. */
export function SetPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(setTeacherPassword, null);
  return (
    <form action={action} className={BOX}>
      <label htmlFor="m-new-password" className={LABEL}>
        Құпия сөз
      </label>
      <input
        id="m-new-password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        aria-describedby="m-new-password-hint"
        className={INPUT}
      />
      <p id="m-new-password-hint" className="mt-2 font-ui text-base text-muted">
        Кемінде 8 таңба.
      </p>
      <Alert text={state?.error} />
      <div className="mt-5 flex gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>
          Сақтау
        </button>
      </div>
    </form>
  );
}

/** Admin: invite a teacher by e-mail. */
export function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteFormAction, null);
  return (
    <form action={action} className={BOX}>
      <label htmlFor="a-email" className={LABEL}>
        E-mail
      </label>
      <input id="a-email" name="email" type="email" autoComplete="off" required className={INPUT} />
      {state?.ok ? (
        <p role="status" className="mt-3 font-ui text-base font-bold text-ink">
          {state.message}
        </p>
      ) : (
        <Alert text={state?.message} />
      )}
      <div className="mt-5 flex gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>
          Шақыру
        </button>
      </div>
    </form>
  );
}

const SMALL =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-gold px-4 py-2 font-ui text-base font-bold text-ink hover:bg-paper-2 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Admin: send one teacher the password-reset e-mail. */
export function ResetPasswordButton({ email }: { email: string }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(resetPasswordFormAction, null);
  return (
    <form action={action}>
      <input type="hidden" name="email" value={email} />
      <button type="submit" disabled={pending} className={SMALL}>
        Құпия сөзді қалпына келтіру
      </button>
      {state?.ok ? (
        <p role="status" className="mt-2 font-ui text-base text-ink">
          {state.message}
        </p>
      ) : (
        state && (
          <p role="alert" className="mt-2 font-ui text-base font-bold text-kg">
            {state.message}
          </p>
        )
      )}
    </form>
  );
}
