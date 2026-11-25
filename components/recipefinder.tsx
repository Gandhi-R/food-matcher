"use client";

import { useState } from "react";
import ImageInput from "./ImageInput";
import IngredientEditor from "./ingredientseditor";
import RecipeCard from "./Recipecard";
import { postForJson } from "../lib/api";
import { resizeImage } from "../lib/image";
import { type Ingredient, mergeIngredients } from "../lib/ingredients";
import { CATEGORIES, type Category, type Recipe } from "../lib/recipes";

type Props = {
  ingredients: Ingredient[];
  onIngredientsChange: (ingredients: Ingredient[]) => void;
};

export default function RecipeFinder({ ingredients, onIngredientsChange }: Props) {
  const [image, setImage] = useState<File | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>("all");
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [recipeError, setRecipeError] = useState<string | null>(null);

  function handleImageChange(file: File | null) {
    setImage(file);
    setError(null);
    setNotice(null);
  }

  async function handleDetect() {
    if (!image) return;

    setIsDetecting(true);
    setError(null);
    setNotice(null);

    try {
      const formData = new FormData();
      formData.append("image", await resizeImage(image), "bahan.jpg");

      const data = await postForJson<{ ingredients: Ingredient[] }>("/api/detect", { body: formData });

      const detected = data.ingredients;
      if (detected.length === 0) {
        setNotice("Tidak ada bahan makanan yang terdeteksi. Coba foto yang lebih jelas atau ketik manual.");
      } else {
        onIngredientsChange(mergeIngredients(ingredients, detected));
        setNotice(`${detected.length} bahan terdeteksi. Cek dan edit kalau ada yang salah.`);
      }
    } catch (detectError) {
      setError(detectError instanceof Error ? detectError.message : "Terjadi kesalahan.");
    } finally {
      setIsDetecting(false);
    }
  }

  async function handleSearchRecipes() {
    if (ingredients.length === 0) return;

    setIsSearching(true);
    setRecipeError(null);
    setRecipes(null);

    try {
      const data = await postForJson<{ recipes: Recipe[] }>("/api/recipes", {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredients: ingredients.map((item) => item.name), category }),
      });

      setRecipes(data.recipes);
    } catch (searchError) {
      setRecipeError(searchError instanceof Error ? searchError.message : "Terjadi kesalahan.");
    } finally {
      setIsSearching(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="mb-2 font-serif text-lg font-semibold text-amber-950">1. Masukkan bahan</h2>
        <IngredientEditor ingredients={ingredients} onChange={onIngredientsChange} />
      </div>

      <details className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm" open={image !== null}>
        <summary className="cursor-pointer font-semibold text-amber-950">📷 Atau scan dari foto</summary>

        <div className="mt-4">
          <ImageInput onChange={handleImageChange} />

          <button
            onClick={handleDetect}
            disabled={!image || isDetecting}
            className="mt-4 w-full rounded-xl bg-stone-900 px-4 py-3 font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isDetecting ? "Mendeteksi bahan..." : "Deteksi Bahan"}
          </button>

          {error && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          {notice && (
            <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>
          )}
        </div>
      </details>

      <div>
        <h2 className="mb-2 font-serif text-lg font-semibold text-amber-950">2. Cari masakan</h2>

        <div role="radiogroup" aria-label="Jenis hidangan" className="mb-3 grid grid-cols-3 gap-2">
          {CATEGORIES.map((item) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                role="radio"
                aria-checked={active}
                onClick={() => setCategory(item.id)}
                className={`rounded-xl border px-2 py-2 text-sm font-medium transition ${
                  active
                    ? "border-amber-700 bg-amber-100 text-amber-950"
                    : "border-stone-200 bg-white text-stone-600 hover:border-amber-400"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <button
          onClick={handleSearchRecipes}
          disabled={ingredients.length === 0 || isSearching}
          className="w-full rounded-xl bg-amber-700 px-4 py-3 font-medium text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isSearching ? "Mencari resep..." : "Cari Resep"}
        </button>
        <p className="mt-2 text-xs text-stone-500">
          Maksimal 3 resep ditampilkan per pencarian. Penggunaan pencarian juga dibatasi; coba lagi nanti
          jika batasnya tercapai.
        </p>

        {recipeError && (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {recipeError}
          </p>
        )}
      </div>

      {recipes && (
        <section className="space-y-4" aria-label="Hasil resep">
          <h2 className="font-serif text-xl font-bold text-amber-950">Bisa dimasak hari ini</h2>
          {recipes.map((recipe, index) => (
            <RecipeCard key={recipe.title} recipe={recipe} defaultOpen={index === 0} />
          ))}
          <p className="text-xs text-stone-500">
            Resep dibuat oleh AI dan takarannya hanya perkiraan. Pastikan bahan dimasak matang dan cek
            alergi sebelum memasak.
          </p>
        </section>
      )}
    </div>
  );
}