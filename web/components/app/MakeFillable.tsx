import { formFromFileAction } from "@/app/admin/comms-actions";
import { Submit } from "@/components/app/Submit";

/** Turns a PDF or Word file that's already here into a draft form. The file itself doesn't change. */
export function MakeFillable({ id, source, back }: { id: string; source: "document" | "library"; back: string }) {
  return (
    <form action={formFromFileAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="back" value={back} />
      <Submit className="ve-linkbtn">Make fillable</Submit>
    </form>
  );
}
