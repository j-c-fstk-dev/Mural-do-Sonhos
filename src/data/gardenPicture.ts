/**
 * The garden as a picture to share: the scene as it is on the screen, with
 * its pictures and colors, on a card with a title and the app's name.
 */
async function asDataUrl(url: string) {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Falha ao desenhar o jardim."));
    image.src = url;
  });
}

/** The scene drawn on a canvas, width × width·230/320. */
async function sceneImage(svg: SVGSVGElement, width: number) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  // The page's styles don't go along: keep the plant's health colors and
  // tilt, and stop the movement where it is.
  const live = svg.querySelectorAll<SVGElement>("*");
  copy.querySelectorAll<SVGElement>("*").forEach((element, i) => {
    const style = getComputedStyle(live[i]);
    if (style.filter !== "none") element.style.filter = style.filter;
    if (
      element.classList.contains("plant-body") ||
      element.classList.contains("plant-seed")
    ) {
      element.style.transformBox = "fill-box";
      element.style.transformOrigin = "50% 100%";
      element.style.transform = style.transform;
    }
    if (element.classList.contains("butterfly-frames"))
      element.style.transform = "none";
  });
  await Promise.all(
    [...copy.querySelectorAll("image")].map(async (image) => {
      const href = image.getAttribute("href");
      if (href && !href.startsWith("data:"))
        image.setAttribute("href", await asDataUrl(href));
    }),
  );
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(Math.round((width * 230) / 320)));
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(copy)], {
      type: "image/svg+xml",
    }),
  );
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderGardenPicture(
  svg: SVGSVGElement,
  title: string,
  lines: string[],
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fbf5ee";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#7d5f93";
  ctx.font = "700 30px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("MEU JARDIM DOS SONHOS", 540, 130);
  ctx.fillStyle = "#3f3549";
  ctx.font = "64px Georgia, serif";
  ctx.fillText(title, 540, 215);
  const scene = await sceneImage(svg, 960);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(60, 280, 960, 690, 40);
  ctx.clip();
  ctx.drawImage(scene, 60, 280, 960, 690);
  ctx.restore();
  ctx.fillStyle = "#5c5266";
  ctx.font = "36px sans-serif";
  lines.forEach((line, i) => ctx.fillText(line, 540, 1060 + i * 56));
  ctx.fillStyle = "#8a7f94";
  ctx.font = "28px sans-serif";
  ctx.fillText("Feito com o Mural dos Sonhos", 540, 1280);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Falha ao desenhar o jardim.")),
      "image/png",
    ),
  );
}
