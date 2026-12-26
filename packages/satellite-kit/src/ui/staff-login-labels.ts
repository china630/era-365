export type StaffLoginFormLabels = {
  loginTitle: string;
  email: string;
  password: string;
  submitLogin: string;
  submitBusy: string;
  pickOrganizationTitle: string;
  pickOrganizationHint: string;
  organization: string;
  continue: string;
  loginFailed: string;
  forgotPassword?: string;
};

/** Labels from next-intl `auth` + `staffLogin` namespaces (i18n-common). */
export function buildStaffLoginLabels(
  tAuth: (key: string) => string,
  tStaff: (key: string) => string,
): StaffLoginFormLabels {
  return {
    loginTitle: tAuth("loginTitle"),
    email: tAuth("email"),
    password: tAuth("password"),
    submitLogin: tAuth("submitLogin"),
    submitBusy: tAuth("submitBusy"),
    pickOrganizationTitle: tStaff("pickOrganizationTitle"),
    pickOrganizationHint: tStaff("pickOrganizationHint"),
    organization: tStaff("organization"),
    continue: tStaff("continue"),
    loginFailed: tAuth("loginFailed"),
    forgotPassword: tStaff("forgotPassword"),
  };
}