
const button = document.getElementById("myButton");
const message = document.getElementById("message");

button.addEventListener("click", function() {
    message.textContent = "Welcome! Let's get started 🎉";

    button.textContent = "Clicked!";
});
