"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SUBJECT_FIELDS, type Subject } from "@/lib/crypto/subject";

type SubjectFormProps = {
  value: Subject;
  onChange: (subject: Subject) => void;
  disabled?: boolean;
};

export function SubjectForm({ value, onChange, disabled }: SubjectFormProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {SUBJECT_FIELDS.map((field) => (
        <div key={field.key} className="space-y-2">
          <Label htmlFor={field.key}>
            {field.label}
            <span className="text-muted-foreground ml-1 font-mono text-xs">
              {field.abbr}
            </span>
          </Label>
          <Input
            id={field.key}
            value={value[field.key] ?? ""}
            placeholder={field.placeholder}
            disabled={disabled}
            maxLength={field.key === "country" ? 2 : undefined}
            onChange={(event) =>
              onChange({ ...value, [field.key]: event.target.value })
            }
          />
        </div>
      ))}
    </div>
  );
}
