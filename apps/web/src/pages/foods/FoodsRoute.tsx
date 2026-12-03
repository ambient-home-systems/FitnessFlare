import { useParams, useSearch } from "@tanstack/react-router";
import { FoodEditorPage } from "./FoodEditorPage";
import { FoodPage } from "./FoodPage";
import { LibraryPage } from "./LibraryPage";
import { MealEditorPage } from "./MealEditorPage";
import { MealPage } from "./MealPage";

// The routes' components (T1.18): each reads what the route has already checked.

export function LibraryRoute() {
  const { kind } = useSearch({ from: "/foods" });
  return <LibraryPage kind={kind ?? "foods"} />;
}

export function NewFoodRoute() {
  const { name, barcode } = useSearch({ from: "/foods/new" });
  return <FoodEditorPage mode="new" name={name} barcode={barcode} />;
}

export function FoodRoute() {
  const { foodId } = useParams({ from: "/foods/$foodId" });
  return <FoodPage key={foodId} id={foodId} />;
}

export function EditFoodRoute() {
  const { foodId } = useParams({ from: "/foods/$foodId/edit" });
  return <FoodEditorPage key={foodId} mode="edit" id={foodId} />;
}

export function CopyFoodRoute() {
  const { foodId } = useParams({ from: "/foods/$foodId/copy" });
  return <FoodEditorPage key={foodId} mode="copy" id={foodId} />;
}

export function NewMealRoute() {
  return <MealEditorPage mode="new" />;
}

export function MealRoute() {
  const { mealId } = useParams({ from: "/meals/$mealId" });
  return <MealPage key={mealId} id={mealId} />;
}

export function EditMealRoute() {
  const { mealId } = useParams({ from: "/meals/$mealId/edit" });
  return <MealEditorPage key={mealId} mode="edit" id={mealId} />;
}

export function CopyMealRoute() {
  const { mealId } = useParams({ from: "/meals/$mealId/copy" });
  return <MealEditorPage key={mealId} mode="copy" id={mealId} />;
}
