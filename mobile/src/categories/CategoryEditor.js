import { useSQLiteContext } from "expo-sqlite";
import NameEditor from "../components/NameEditor";
import { addCategory, deleteCategory, renameCategory } from "./categoriesDb";
import { CATEGORY_NAME_MAX } from "./validateCategory";

/**
 * The box on the Categories screen to add, rename or delete one category
 * (the shared NameEditor, filled in for categories).
 *
 * `editing` says what to do (null keeps the box closed):
 *   { type: "expense" }   add a main category of that type
 *   { parent: main }      add a sub-category to that main category
 *   { category: c }       rename or delete c (a main category comes with its `subs`)
 * onDone is called after a change is saved, so the screen can read the list again.
 */
export default function CategoryEditor({ editing, onClose, onDone }) {
  const db = useSQLiteContext();
  const { category = null, parent = null, type = null } = editing ?? {};

  let title;
  if (category) title = `Edit “${category.name}”`;
  else if (parent) title = `New sub-category in ${parent.name}`;
  else title = type === "income" ? "New income category" : "New spending category";

  async function save(name) {
    let result;
    if (category) result = await renameCategory(db, category.id, name);
    else if (parent) result = await addCategory(db, { name, parentId: parent.id });
    else result = await addCategory(db, { name, type });
    if (!result.error) onDone();
    return result;
  }

  // What deleting would do, said before it happens.
  let deletion = null;
  if (category) {
    const subCount = category.subs?.length ?? 0;
    const paymentCount = category.payment_count ?? 0;
    let warning;
    if (subCount > 0) {
      warning = `It has ${subCount} ${subCount === 1 ? "sub-category" : "sub-categories"}. Delete those first.`;
    } else if (paymentCount === 1) {
      warning = "1 payment uses it. It’ll be kept and become Uncategorised.";
    } else if (paymentCount > 1) {
      warning = `${paymentCount} payments use it. They’ll be kept and become Uncategorised.`;
    } else {
      warning = "No payments use it.";
    }
    deletion = {
      label: "Delete category",
      warning,
      blocked: subCount > 0,
      onDelete: async () => {
        const result = await deleteCategory(db, category.id);
        if (!result.error) onDone();
        return result;
      },
    };
  }

  return (
    <NameEditor
      visible={!!editing}
      title={title}
      initialName={category?.name ?? ""}
      maxLength={CATEGORY_NAME_MAX}
      saveLabel={category ? "Save name" : "Add"}
      onSave={save}
      deletion={deletion}
      onClose={onClose}
    />
  );
}
