document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const recipeForm = document.getElementById('recipe-form');
    const recipeFormContainer = document.getElementById('recipe-form-container');
    const recipeDisplay = document.getElementById('recipe-display');
    const addIngredientBtn = document.getElementById('add-ingredient');
    const addStepBtn = document.getElementById('add-step');
    const ingredientsList = document.getElementById('ingredients-list');
    const instructionsList = document.getElementById('instructions-list');
    const scaleBtn = document.getElementById('scale-btn');
    const exportPdfBtn = document.getElementById('export-pdf');
    const emailRecipeBtn = document.getElementById('email-recipe');
    const startOverBtn = document.getElementById('start-over');
    const pdfImportInput = document.getElementById('pdf-import');
    const pdfTextOutput = document.getElementById('pdf-text-output');

    // --- Global State ---
    let recipeData = {};

    // --- Utility Functions ---
    /**
     * Converts a decimal to a simple fraction string (e.g., 0.5 -> "1/2").
     * Handles common cooking fractions.
     * @param {number} decimal - The decimal to convert.
     * @returns {string} The formatted quantity as a string.
     */
    function formatQuantity(decimal) {
        if (decimal === 0) return "0";
        if (decimal > 1) {
            const whole = Math.floor(decimal);
            const frac = decimal - whole;
            return frac > 0.01 ? `${whole} ${formatQuantity(frac)}` : `${whole}`;
        }

        const tolerance = 1.0E-6;
        const fractions = [
            { d: 2, n: 1, val: 1/2 }, { d: 3, n: 1, val: 1/3 }, { d: 3, n: 2, val: 2/3 },
            { d: 4, n: 1, val: 1/4 }, { d: 4, n: 3, val: 3/4 }, { d: 8, n: 1, val: 1/8 },
            { d: 8, n: 3, val: 3/8 }, { d: 8, n: 5, val: 5/8 }, { d: 8, n: 7, val: 7/8 }
        ];

        for (let i = 0; i < fractions.length; i++) {
            if (Math.abs(decimal - fractions[i].val) < tolerance) {
                return `${fractions[i].n}/${fractions[i].d}`;
            }
        }
        return decimal.toFixed(2).replace(/\.00$/, ''); // Fallback to 2 decimal places
    }

    /**
     * Parses a quantity string that might be a fraction (e.g., "1/2") or mixed number ("1 1/2").
     * @param {string} input - The quantity string.
     * @returns {number} The quantity as a decimal number.
     */
    function parseQuantity(input) {
        if (!input) return 0;
        input = input.trim();
        let total = 0;
        const parts = input.split(' ');
        
        parts.forEach(part => {
            if (part.includes('/')) {
                const [num, den] = part.split('/').map(Number);
                if (den !== 0) {
                    total += num / den;
                }
            } else if (!isNaN(part)) {
                total += parseFloat(part);
            }
        });
        return total;
    }

    // --- Dynamic Form Functions ---
    function addIngredient() {
        const div = document.createElement('div');
        div.className = 'ingredient-row';
        div.innerHTML = `
            <input type="text" class="ingredient-qty" placeholder="e.g., 1/2 or 1.5">
            <input type="text" class="ingredient-unit" placeholder="e.g., cups, tbsp">
            <input type="text" class="ingredient-name" placeholder="e.g., Flour" required>
            <button type="button" class="delete-btn">X</button>
        `;
        ingredientsList.appendChild(div);
        div.querySelector('.delete-btn').addEventListener('click', () => div.remove());
    }

    function addStep() {
        const div = document.createElement('div');
        div.className = 'instruction-step';
        div.innerHTML = `
            <textarea class="instruction-text" placeholder="Describe this step..." required></textarea>
            <button type="button" class="delete-btn">X</button>
        `;
        instructionsList.appendChild(div);
        div.querySelector('.delete-btn').addEventListener('click', () => div.remove());
    }

    // --- Core Logic ---
    function handleFormSubmit(e) {
        e.preventDefault();

        const ingredients = [];
        document.querySelectorAll('.ingredient-row').forEach(row => {
            const qtyInput = row.querySelector('.ingredient-qty').value;
            ingredients.push({
                originalQty: parseQuantity(qtyInput),
                unit: row.querySelector('.ingredient-unit').value,
                name: row.querySelector('.ingredient-name').value,
            });
        });

        const instructions = [];
        document.querySelectorAll('.instruction-step').forEach(step => {
            instructions.push(step.querySelector('.instruction-text').value);
        });

        recipeData = {
            title: document.getElementById('recipe-title').value,
            originalServings: parseFloat(document.getElementById('original-servings').value),
            ingredients: ingredients,
            instructions: instructions
        };

        recipeFormContainer.classList.add('hidden');
        recipeDisplay.classList.remove('hidden');
        document.getElementById('new-servings').value = recipeData.originalServings;
        displayScaledRecipe();
    }
    
    function displayScaledRecipe() {
        const newServings = parseFloat(document.getElementById('new-servings').value);
        if (isNaN(newServings) || newServings <= 0) {
            alert("Please enter a valid number of servings.");
            return;
        }

        const scaleFactor = newServings / recipeData.originalServings;

        // Display Title and Serving Count
        document.getElementById('display-title').textContent = recipeData.title;
        document.getElementById('servings-count').textContent = newServings;

        // Scale and Display Ingredients
        const scaledIngredientsEl = document.getElementById('scaled-ingredients');
        scaledIngredientsEl.innerHTML = '';
        recipeData.ingredients.forEach(ing => {
            const newQty = ing.originalQty * scaleFactor;
            const li = document.createElement('li');
            li.textContent = `${formatQuantity(newQty)} ${ing.unit} ${ing.name}`;
            scaledIngredientsEl.appendChild(li);
        });

        // Scale and Display Instructions
        const scaledInstructionsEl = document.getElementById('scaled-instructions');
        scaledInstructionsEl.innerHTML = '';
        recipeData.instructions.forEach(step => {
            const scaledStep = step.replace(/[\d\.]+/g, (match) => {
                // Only scale numbers that are likely measurements, not step numbers or temperatures.
                // This is a simple heuristic and might not be perfect.
                const num = parseFloat(match);
                if (!isNaN(num)) {
                    // Avoid scaling huge numbers (like oven temps) or tiny ones (like step numbers)
                    if (num > 50 || num < 1) return match;
                    return formatQuantity(num * scaleFactor);
                }
                return match;
            });
            const li = document.createElement('li');
            li.textContent = scaledStep;
            scaledInstructionsEl.appendChild(li);
        });
    }

    // --- Export and Action Functions ---
    function exportToPdf() {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        
        const title = document.getElementById('display-title').textContent;
        const servings = document.getElementById('servings-count').textContent;

        doc.setFontSize(20);
        doc.text(title, 15, 20);
        doc.setFontSize(12);
        doc.text(`Servings: ${servings}`, 15, 30);

        const ingredientData = [];
        document.querySelectorAll('#scaled-ingredients li').forEach(li => {
            ingredientData.push([li.textContent]);
        });
        
        doc.autoTable({
            startY: 40,
            head: [['Ingredients']],
            body: ingredientData,
            theme: 'striped',
            headStyles: { fillColor: [76, 175, 80] }
        });

        const instructionsData = [];
        document.querySelectorAll('#scaled-instructions li').forEach(li => {
            instructionsData.push(li.textContent);
        });

        doc.autoTable({
            startY: doc.autoTable.previous.finalY + 10,
            head: [['Instructions']],
            body: instructionsData.map((text, i) => [`${i+1}. ${text}`]),
            theme: 'grid',
            headStyles: { fillColor: [76, 175, 80] }
        });
        
        doc.save(`${title.toLowerCase().replace(/\s/g, '-')}.pdf`);
    }

    function emailRecipe() {
        let body = `Recipe: ${document.getElementById('display-title').textContent}\n`;
        body += `Servings: ${document.getElementById('servings-count').textContent}\n\n`;

        body += 'Ingredients:\n';
        document.querySelectorAll('#scaled-ingredients li').forEach(li => {
            body += `- ${li.textContent}\n`;
        });

        body += '\nInstructions:\n';
        document.querySelectorAll('#scaled-instructions li').forEach((li, i) => {
            body += `${i+1}. ${li.textContent}\n`;
        });
        
        const subject = `Recipe: ${document.getElementById('display-title').textContent}`;
        window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }

    // --- PDF Import ---
    async function handlePdfImport(event) {
        const file = event.target.files[0];
        if (!file || file.type !== 'application/pdf') {
            pdfTextOutput.value = "Please select a PDF file.";
            return;
        }

        const fileReader = new FileReader();
        fileReader.onload = async function() {
            const typedarray = new Uint8Array(this.result);
            pdfTextOutput.value = "Processing PDF...";
            try {
                // Setting up the worker
                pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.11.338/pdf.worker.min.js`;

                const pdf = await pdfjsLib.getDocument(typedarray).promise;
                let fullText = '';
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const textContent = await page.getTextContent();
                    fullText += textContent.items.map(item => item.str).join(' ') + '\n\n';
                }
                pdfTextOutput.value = fullText;
            } catch (error) {
                pdfTextOutput.value = `Error processing PDF: ${error.message}`;
            }
        };
        fileReader.readAsArrayBuffer(file);
    }
    
    // --- Event Listeners ---
    addIngredientBtn.addEventListener('click', addIngredient);
    addStepBtn.addEventListener('click', addStep);
    recipeForm.addEventListener('submit', handleFormSubmit);
    scaleBtn.addEventListener('click', displayScaledRecipe);
    exportPdfBtn.addEventListener('click', exportToPdf);
    emailRecipeBtn.addEventListener('click', emailRecipe);
    pdfImportInput.addEventListener('change', handlePdfImport);
    startOverBtn.addEventListener('click', () => location.reload());

    // --- Initial Setup ---
    addIngredient(); // Add one initial ingredient row
    addStep(); // Add one initial instruction step
});
