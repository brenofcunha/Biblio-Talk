const fs = require("node:fs");
const font = "node_modules/@expo-google-fonts/fraunces/";
const js = require("esbuild").buildSync({
  entryPoints: ["browser.tsx"],
  bundle: true,
  minify: true,
  write: false,
}).outputFiles[0].text;
const html = fs
  .readFileSync("template.html", "utf8")
  .replace(
    "__FONT__",
    fs
      .readFileSync(font + "600SemiBold/Fraunces_600SemiBold.ttf")
      .toString("base64"),
  )
  .replace("__SCRIPT__", () => js.replaceAll("</script", "<\\/script"));
fs.writeFileSync(
  "Lume.html",
  html + "<!--" + fs.readFileSync(font + "LICENSE_FONT", "utf8") + "-->",
);
