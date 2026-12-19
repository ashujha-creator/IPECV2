
const colorButton = document.getElementById("colorButton");

const colors = [
    "#ff7675",
    "#74b9ff",
    "#55efc4",
    "#ffeaa7",
    "#a29bfe",
    "#fd79a8"
];

colorButton.addEventListener("click", function() {
    const randomIndex = Math.floor(Math.random() * colors.length);

    document.body.style.background = colors[randomIndex];
});
