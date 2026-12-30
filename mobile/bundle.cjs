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
const bridge = fs.readFileSync("bridge.js", "utf8");
const app = html
  .replace("</style>", "#app{width:100%;height:100%;border-radius:0}</style>")
  .replace(
    "<script>",
    () => "<script>(()=>{" + bridge + "})();</script><script>",
  );
fs.writeFileSync(
  "generated.cjs",
  "module.exports=" +
    JSON.stringify(
      app + "<!--" + fs.readFileSync(font + "LICENSE_FONT", "utf8") + "-->",
    ),
);
