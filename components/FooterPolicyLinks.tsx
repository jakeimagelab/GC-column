import type { ReactNode } from "react";
import type { SiteContent } from "@/content/site-content-types";
import { attributeEditProps, getText, textEditProps } from "@/content/site-content-types";

export function FooterPolicyLinks({ content, className, includePatientRights = true, children }: { content: SiteContent; className?: string; includePatientRights?: boolean; children?: ReactNode }) {
  return (
    <p className={className}>
      <a href={getText(content, "home.footer.privacyUrl")} {...attributeEditProps("home.footer.privacyUrl", "href")}>
        <span {...textEditProps("home.footer.privacyLabel")}>{getText(content, "home.footer.privacyLabel")}</span>
      </a>
      <span aria-hidden="true"> · </span>
      <a href={getText(content, "home.footer.nonpayUrl")} {...attributeEditProps("home.footer.nonpayUrl", "href")}>
        <span {...textEditProps("home.footer.nonpayLabel")}>{getText(content, "home.footer.nonpayLabel")}</span>
      </a>
      {includePatientRights ? <><span aria-hidden="true"> · </span><span {...textEditProps("home.footer.patientRightsLabel")}>{getText(content, "home.footer.patientRightsLabel")}</span></> : null}
      {children ? <><span aria-hidden="true"> · </span>{children}</> : null}
    </p>
  );
}
