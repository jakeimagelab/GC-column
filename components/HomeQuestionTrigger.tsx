"use client";

import { textEditProps } from "@/content/site-content-types";

type HomeQuestionTriggerProps = {
  className?: string;
  editId: string;
  label: string;
  dialogId?: string;
};

export function HomeQuestionTrigger({ className, editId, label, dialogId = "home-question-dialog" }: HomeQuestionTriggerProps) {
  const openQuestion = () => {
    window.dispatchEvent(new Event("glory:open-home-question"));
  };

  return <button type="button" className={className} onClick={openQuestion} aria-haspopup="dialog" aria-controls={dialogId} data-edit-control><span {...textEditProps(editId)}>{label}</span></button>;
}
