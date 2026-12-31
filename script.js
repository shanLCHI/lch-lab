const API_URL = "https://script.google.com/macros/s/AKfycbz6YdyEqxms1HiyBSHoYF0lUFM1BAlPdIjqxZjQifZv28pwjdU5z9ezZSzQyVzh_KtV/exec";

let surveyData = [];
let surveyHeaders = [];
let charts = {};
let dashboardLoading = false;


function loadDashboard() {
    if (dashboardLoading) return;
    dashboardLoading = true;
    setStatus("Loading survey data…");

    const callbackName = "surveyCallback_" + Date.now();
    const script = document.createElement("script");
    let finished = false;
    const finish = () => {
        if (finished) return;
        finished = true;
        dashboardLoading = false;
        delete window[callbackName];
        script.remove();
    };
    const timeout = setTimeout(() => {
        finish();
        setStatus("Request timed out. Check the Apps Script deployment and access settings.");
    }, 20000);

    window[callbackName] = result => {
        clearTimeout(timeout);
        try {
            if (!result || !result.success) throw new Error(result?.message || "Invalid API response.");
            surveyHeaders = result.data?.headers || [];
            surveyData = result.data?.responses || [];
            populateYearFilter();
            updatePeriodOptions();
            renderDashboard();
            const updated = document.getElementById("lastUpdated");
            if (updated) updated.textContent = "Updated " + new Date().toLocaleString();
            setStatus(`Loaded ${surveyData.length} survey response(s).`);
        } catch (error) {
            console.error("Dashboard processing error:", error);
            setStatus("Dashboard error: " + error.message);
        } finally {
            clearTimeout(timeout);
            finish();
        }
    };

    script.onerror = () => {
        clearTimeout(timeout);
        finish();
        setStatus("Could not load Apps Script. Verify the current /exec URL and deploy access as Anyone.");
        console.error("Apps Script JSONP request failed:", script.src);
    };

    script.src = API_URL + "?callback=" + encodeURIComponent(callbackName) + "&_=" + Date.now();
    document.body.appendChild(script);
}

function setStatus(message) {
    const el = document.getElementById("statusMessage");
    if (el) el.textContent = message;
}
function getHeader(prefix) {
    return surveyHeaders.find(h => String(h).trim().startsWith(prefix));
}
function getTimestamp(record) {
    const header = getHeader("Timestamp");
    if (!header || !record[header]) return null;
    const date = new Date(record[header]);
    return Number.isNaN(date.getTime()) ? null : date;
}
function getRating(value) {
    if (value === "" || value === null || value === undefined) return null;
    const n = Number(value);
    return [1, 2, 3].includes(n) ? n : null;
}
function selectedYear() {
    return document.getElementById("yearFilter")?.value || "ALL";
}
function periodType() {
    return "quarter";
}
function periodValue() {
    return document.getElementById("periodFilter")?.value || "ALL";
}
function populateYearFilter() {
    const select = document.getElementById("yearFilter");
    if (!select) return;
    const old = select.value;
    const years = [...new Set(surveyData.map(getTimestamp).filter(Boolean).map(d => d.getFullYear()))].sort((a, b) => b - a);
    select.innerHTML = '<option value="ALL">All years</option>' + years.map(y => `<option value="${y}">${y}</option>`).join("");
    select.value = years.includes(Number(old)) ? old : (years.length ? String(years[0]) : "ALL");
}

function updatePeriodOptions() {
    const select = document.getElementById("periodFilter");
    if (!select) return;

    const old = select.value || "ALL";

    select.innerHTML = `
        <option value="ALL">All quarters</option>
        <option value="1">Quarter 1 (Jan – Mar)</option>
        <option value="2">Quarter 2 (Apr – Jun)</option>
        <option value="3">Quarter 3 (Jul – Sep)</option>
        <option value="4">Quarter 4 (Oct – Dec)</option>
    `;

    select.value = ["ALL", "1", "2", "3", "4"].includes(old)
        ? old
        : "ALL";
}

function createPeriodNavigator() {
    const select = document.getElementById("periodFilter");
    if (!select || document.getElementById("periodNavigator")) return;

    const navigator = document.createElement("div");
    navigator.id = "periodNavigator";

    navigator.innerHTML = `
        <button type="button" id="previousPeriodBtn" aria-label="Previous quarter">
            &#10094;
        </button>

        <div id="periodNavigatorLabel">All quarters</div>

        <button type="button" id="nextPeriodBtn" aria-label="Next quarter">
            &#10095;
        </button>
    `;

    select.insertAdjacentElement("afterend", navigator);

    document.getElementById("previousPeriodBtn").addEventListener("click", () => {
        changeQuarter(-1);
    });

    document.getElementById("nextPeriodBtn").addEventListener("click", () => {
        changeQuarter(1);
    });

    // Swipe support on chart area
    const chartArea = document.getElementById("questionChart");

    if (chartArea) {
        let startX = 0;
        let startY = 0;

        chartArea.addEventListener("touchstart", event => {
            startX = event.changedTouches[0].screenX;
            startY = event.changedTouches[0].screenY;
        }, { passive: true });

        chartArea.addEventListener("touchend", event => {
            const endX = event.changedTouches[0].screenX;
            const endY = event.changedTouches[0].screenY;

            const diffX = endX - startX;
            const diffY = endY - startY;

            if (Math.abs(diffX) > 60 && Math.abs(diffX) > Math.abs(diffY)) {
                changeQuarter(diffX > 0 ? -1 : 1);
            }
        }, { passive: true });
    }
}

function changeQuarter(direction) {
    const period = document.getElementById("periodFilter");
    const yearSelect = document.getElementById("yearFilter");

    if (!period || !yearSelect) return;

    let year = Number(yearSelect.value);
    let quarter = Number(period.value);

    if (period.value === "ALL") {
        quarter = direction > 0 ? 1 : 4;
        if (yearSelect.value === "ALL") {
            year = new Date().getFullYear();
        }
    } else {
        quarter += direction;

        if (quarter > 4) {
            quarter = 1;
            year++;
        } else if (quarter < 1) {
            quarter = 4;
            year--;
        }
    }

    const availableYears = [...yearSelect.options]
        .map(option => option.value)
        .filter(value => value !== "ALL")
        .map(Number);

    if (!availableYears.includes(year)) return;

    yearSelect.value = String(year);
    period.value = String(quarter);

    updatePeriodNavigator();
    renderDashboard();
}

function updatePeriodNavigator() {
    const period = document.getElementById("periodFilter");
    const year = document.getElementById("yearFilter");
    const label = document.getElementById("periodNavigatorLabel");

    if (!period || !year || !label) return;

    label.textContent = period.value === "ALL"
        ? `All quarters · ${year.value === "ALL" ? "All years" : year.value}`
        : `Q${period.value} · ${year.value}`;

    const previous = document.getElementById("previousPeriodBtn");
    const next = document.getElementById("nextPeriodBtn");

    if (previous) previous.disabled = period.value === "ALL" && year.value === "ALL";
    if (next) next.disabled = period.value === "ALL" && year.value === "ALL";
}

function periodIndex(date) {
    return Math.floor(date.getMonth() / 3) + 1;
}
function matchesPeriod(date, year, period) {
    if (!date) return false;
    if (year !== "ALL" && date.getFullYear() !== Number(year)) return false;
    if (period !== "ALL" && periodIndex(date) !== Number(period)) return false;
    return true;
}
function getFilteredResponses() {
    const year = selectedYear(), period = periodValue();
    return surveyData.filter(r => matchesPeriod(getTimestamp(r), year, period));
}
function previousPeriodCount() {
    const year = selectedYear(), period = periodValue(), mode = periodType();
    if (year === "ALL" || period === "ALL") return null;
    const y = Number(year), p = Number(period);
    let previousYear = y, previousPeriod = p - 1;
    if (previousPeriod < (mode === "month" ? 0 : 1)) {
        previousYear--;
        previousPeriod = mode === "month" ? 11 : 4;
    }
    return surveyData.filter(r => {
        const d = getTimestamp(r);
        return d && d.getFullYear() === previousYear && periodIndex(d) === previousPeriod;
    }).length;
}
function getSelectedQuestionNumber() {
    return Number(document.getElementById("questionFilter")?.value || 1);
}

function updateQuestionNavigator() {
    const number = getSelectedQuestionNumber();

    const label = document.getElementById("questionNavLabel");
    if (label) {
        label.textContent = `Question ${number} of 7`;
    }

    const previous = document.getElementById("previousQuestionBtn");
    const next = document.getElementById("nextQuestionBtn");

    if (previous) {
        previous.setAttribute(
            "aria-label",
            `Previous question. Currently question ${number}.`
        );
    }

    if (next) {
        next.setAttribute(
            "aria-label",
            `Next question. Currently question ${number}.`
        );
    }
}

function changeQuestion(direction) {
    const select = document.getElementById("questionFilter");
    if (!select) return;

    let question = getSelectedQuestionNumber();

    question += direction;

    // Continuous navigation: Question 7 → Question 1
    if (question > 7) question = 1;
    if (question < 1) question = 7;

    const chartArea = document.querySelector(".trend-chart-area");

    if (chartArea) {
        chartArea.classList.remove("question-transition");

        // Restart the animation
        void chartArea.offsetWidth;

        chartArea.classList.add("question-transition");
    }

    select.value = String(question);

    renderDashboard();
}

function initializeQuestionNavigator() {
    const previous = document.getElementById("previousQuestionBtn");
    const next = document.getElementById("nextQuestionBtn");
    const chartArea = document.querySelector(".trend-chart-area");

    if (previous) {
        previous.addEventListener("click", () => changeQuestion(-1));
    }

    if (next) {
        next.addEventListener("click", () => changeQuestion(1));
    }

    // Mobile swipe navigation
    if (chartArea) {
        let startX = 0;
        let startY = 0;

        chartArea.addEventListener("touchstart", event => {
            startX = event.changedTouches[0].screenX;
            startY = event.changedTouches[0].screenY;
        }, { passive: true });

        chartArea.addEventListener("touchend", event => {
            const endX = event.changedTouches[0].screenX;
            const endY = event.changedTouches[0].screenY;

            const diffX = endX - startX;
            const diffY = endY - startY;

            if (
                Math.abs(diffX) > 60 &&
                Math.abs(diffX) > Math.abs(diffY)
            ) {
                changeQuestion(diffX > 0 ? -1 : 1);
            }
        }, { passive: true });
    }

    updateQuestionNavigator();
}

function getQuestionHeader(number) {
    return getHeader(String(number) + ".");
}
function questionOptions(number) {
    return number === 7
        ? [
            { key: "Yes", label: "Yes" },
            { key: "No", label: "No" }
        ]
        : [
            { key: "1", label: "1 · Poor" },
            { key: "2", label: "3 · Fair" },
            { key: "3", label: "5 · Excellent" }
        ];
}
function normalizeAnswer(value, number) {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    if (number === 7) {
        const answer = String(value).trim().toLowerCase();
        return answer === "yes" ? "Yes" : answer === "no" ? "No" : null;
    }
    const rating = getRating(value);
    return rating === null ? null : String(rating);
}
function countQuestionAnswers(records, number) {
    const header = getQuestionHeader(number);
    const counts = {};
    questionOptions(number).forEach(option => counts[option.key] = 0);
    if (!header) return counts;
    records.forEach(record => {
        const answer = normalizeAnswer(record[header], number);
        if (answer !== null && Object.prototype.hasOwnProperty.call(counts, answer)) counts[answer]++;
    });
    return counts;
}
function totalAnswers(counts) {
    return Object.values(counts).reduce((sum, value) => sum + value, 0);
}
function getPreviousPeriodRecords() {
    const year = selectedYear(), period = periodValue(), mode = periodType();
    if (year === "ALL" || period === "ALL") return null;
    const y = Number(year), p = Number(period);
    let previousYear = y, previousPeriod = p - 1;
    if (previousPeriod < (mode === "month" ? 0 : 1)) {
        previousYear--;
        previousPeriod = mode === "month" ? 11 : 4;
    }
    return surveyData.filter(record => {
        const date = getTimestamp(record);
        return date && date.getFullYear() === previousYear && periodIndex(date) === previousPeriod;
    });
}
function renderDashboard() {
    const records = getFilteredResponses();
    const number = getSelectedQuestionNumber();
    updateQuestionNavigator();
    const header = getQuestionHeader(number);
    const options = questionOptions(number);
    const counts = countQuestionAnswers(records, number);
    const validResponses = totalAnswers(counts);

    const year = selectedYear();
    const period = periodValue();
    const mode = periodType();

    const periodName = period === "ALL"
        ? "All quarters"
        : "Quarter " + period;

    setText("periodCaption", `${periodName} · ${year === "ALL" ? "All years" : year}`);
    setText("selectedQuestionText", header || `Question ${number} (header not found)`);
    setText(
        "trendCaption",
        period === "ALL"
            ? "Monthly response breakdown"
            : `Monthly breakdown · Quarter ${period}`
    );
    setText("totalLabel", "Valid answers");
    setText("totalResponses", validResponses);

    // Previous period
    const previousRecords = getPreviousPeriodRecords();
    const previousCounts = previousRecords === null
        ? null
        : countQuestionAnswers(previousRecords, number);

    const previousTotal = previousCounts === null
        ? null
        : totalAnswers(previousCounts);

    // Compare Excellent responses, or Yes responses for Question 7
    const positiveKey = number === 7 ? "Yes" : "3";
    const positiveLabel = number === 7 ? "Yes" : "Excellent";

    const currentPositive = counts[positiveKey] || 0;
    const previousPositive = previousCounts === null
        ? null
        : previousCounts[positiveKey] || 0;

    setText(
        "responseComparison",
        previousPositive === null
            ? `Select a quarter to compare ${positiveLabel} responses`
            : compareText(currentPositive, previousPositive, positiveLabel)
    );

    setText("currentPeriodCount", currentPositive);
    setText("previousPeriodCount", previousPositive === null ? "—" : previousPositive);

    // Difference in Excellent responses
    const diffEl = document.getElementById("periodDifference");

    if (diffEl) {
        if (previousPositive === null) {
            diffEl.textContent = "—";
            diffEl.className = "";
        } else {
            const diff = currentPositive - previousPositive;

            const percentage = previousPositive === 0
                ? (diff > 0 ? "New" : "0.0%")
                : (Math.abs(diff / previousPositive * 100).toFixed(1) + "%");

            diffEl.textContent =
                `${diff > 0 ? "+" : ""}${diff} (${diff > 0 ? "+" : diff < 0 ? "−" : ""}${percentage})`;

            diffEl.className = diff > 0
                ? "positive"
                : diff < 0
                    ? "negative"
                    : "";
        }
    }

    // Answer summary cards
    const displayOptions = number === 7
        ? [
            { key: "Yes", label: "Yes" },
            { key: "No", label: "No" },
            { key: "", label: "No answer" }
        ]
        : [
            { key: "3", label: "Excellent (5)" },
            { key: "2", label: "Fair (3)" },
            { key: "1", label: "Poor (1)" }
        ];

    displayOptions.forEach((option, index) => {
        const slot = index + 1;

        const count = option.key
            ? counts[option.key] || 0
            : Math.max(0, records.length - validResponses);

        setText(`option${slot}Label`, option.label);
        setText(`option${slot}Count`, count);

        setText(
            `option${slot}Share`,
            `${records.length ? (count / records.length * 100).toFixed(1) : "0.0"}% of all records`
        );
    });

    setText(
        "responseRate",
        `${records.length ? (validResponses / records.length * 100).toFixed(1) : "0.0"}%`
    );

    setText(
        "trendDescription",
        previousCounts === null
            ? `${positiveLabel} responses for ${periodName.toLowerCase()}`
            : `${positiveLabel} responses compared with the previous ${mode}`
    );

    renderQuestionChart(number, records);
    renderRatingSummary(number, counts, previousCounts);

    renderWrittenFeedback(records);
}

function compareText(current, previous, label) {
    const diff = current - previous;

    if (previous === 0) {
        return diff > 0
            ? `↑ ${diff} more ${label} responses than previous period`
            : "No change vs previous period";
    }

    const pct = Math.abs(diff / previous * 100).toFixed(1);

    return diff > 0
        ? `↑ ${pct}% more ${label} responses vs previous period`
        : diff < 0
            ? `↓ ${pct}% fewer ${label} responses vs previous period`
            : `No change in ${label} responses`;
}
function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function renderQuestionChart(number, records) {
    const options = questionOptions(number);

    const monthNames = [
        "January", "February", "March",
        "April", "May", "June",
        "July", "August", "September",
        "October", "November", "December"
    ];

    // Determine which months to display
    const selectedPeriod = periodValue();

    const months = selectedPeriod === "ALL"
        ? Array.from({ length: 12 }, (_, i) => i)
        : Array.from(
            { length: 3 },
            (_, i) => (Number(selectedPeriod) - 1) * 3 + i
        );

    // Count answers per month
    const monthlyCounts = {};

    options.forEach(option => {
        monthlyCounts[option.key] = Array(12).fill(0);
    });

    const header = getQuestionHeader(number);

    records.forEach(record => {
        const date = getTimestamp(record);
        if (!date || !header) return;

        const answer = normalizeAnswer(record[header], number);

        if (
            answer !== null &&
            monthlyCounts[answer] !== undefined
        ) {
            monthlyCounts[answer][date.getMonth()]++;
        }
    });

    // Dataset colors
    const colors = number === 7
        ? {
            Yes: "#168653",
            No: "#dc6b65"
        }
        : {
            "3": "#168653",
            "2": "#e5a63b",
            "1": "#dc6b65"
        };

    const datasets = options.map(option => ({
        label: option.label,

        data: months.map(month =>
            monthlyCounts[option.key][month]
        ),

        backgroundColor: colors[option.key],
        borderRadius: 6,
        maxBarThickness: 38
    }));

    // Display values above bars
    const valueLabelsPlugin = {
        id: "monthlyValueLabels",

        afterDatasetsDraw(chart) {
            const ctx = chart.ctx;

            ctx.save();
            ctx.font = "600 11px Arial, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            ctx.fillStyle = "#263b2e";

            chart.data.datasets.forEach((dataset, index) => {
                chart.getDatasetMeta(index).data.forEach((bar, i) => {
                    const value = dataset.data[i];

                    if (value > 0) {
                        const position = bar.tooltipPosition();

                        ctx.fillText(
                            String(value),
                            position.x,
                            Math.max(14, position.y - 5)
                        );
                    }
                });
            });

            ctx.restore();
        }
    };

    makeChart("questionChart", {
        type: "bar",

        data: {
            labels: months.map(month => monthNames[month]),

            datasets
        },

        plugins: [valueLabelsPlugin],

        options: {
            responsive: true,
            maintainAspectRatio: false,

            layout: {
                padding: {
                    top: 22
                }
            },

            interaction: {
                intersect: false,
                mode: "index"
            },

            plugins: {
                legend: {
                    display: true,
                    position: "bottom"
                },

                tooltip: {
                    callbacks: {
                        label: context =>
                            `${context.dataset.label}: ${context.parsed.y} respondent(s)`
                    }
                }
            },

            scales: {
                x: {
                    grid: {
                        display: false
                    }
                },

                y: {
                    beginAtZero: true,
                    grace: "15%",

                    ticks: {
                        precision: 0,
                        stepSize: 1
                    }
                }
            }
        }
    });
}
function renderRatingSummary(number, counts, previousCounts) {
    const canvas = document.getElementById("questionChart");
    if (!canvas) return;

    let summary = document.getElementById("ratingSummary");

    if (!summary) {
        summary = document.createElement("div");
        summary.id = "ratingSummary";
        canvas.parentElement.insertAdjacentElement("afterend", summary);
    }

    const total = totalAnswers(counts);
    const previousTotal = previousCounts
        ? totalAnswers(previousCounts)
        : 0;

    const positiveKey = number === 7 ? "Yes" : "3";
    const rateLabel = number === 7 ? "Yes Rate" : "Excellency Rate";

    const currentPositive = counts[positiveKey] || 0;

    const previousPositive = previousCounts
        ? previousCounts[positiveKey] || 0
        : 0;

    const currentRate = total > 0
        ? (currentPositive / total * 100).toFixed(2)
        : "0.00";

    const previousRate = previousCounts && previousTotal > 0
        ? (previousPositive / previousTotal * 100).toFixed(2)
        : "—";

    const rows = number === 7
        ? [
            ["Yes", counts.Yes || 0],
            ["No", counts.No || 0]
        ]
        : [
            ["5 · Excellent", counts["3"] || 0],
            ["3 · Fair", counts["2"] || 0],
            ["1 · Poor", counts["1"] || 0]
        ];

    summary.innerHTML = `
        <div class="rating-summary">
            <h3>Rating Summary</h3>

            ${rows.map(([label, count]) => `
                <div class="rating-summary-row">
                    <span>${label}:</span>
                    <strong>
                        ${count} ${count === 1 ? "response" : "responses"}
                    </strong>
                </div>
            `).join("")}

            <div class="rating-summary-rate">
                <div>
    <span>Previous ${rateLabel}</span>
    <strong>${previousRate}${previousRate === "—" ? "" : "%"}</strong>
</div>

<div>
    <span>${rateLabel}</span>
    <strong>${currentRate}%</strong>
</div>
            </div>
        </div>
    `;
}
function renderWrittenFeedback(records) {
    const tbody = document.getElementById("improvementTable");
    if (!tbody) return;

    const q8Header = getHeader("8.");
    const q9Header = getHeader("9.");

    const feedback = records
        .filter(record => {
            const q8 = String(record[q8Header] ?? "").trim();
            const q9 = String(record[q9Header] ?? "").trim();

            return q8 || q9;
        })
        .sort((a, b) =>
            (getTimestamp(b)?.getTime() || 0) -
            (getTimestamp(a)?.getTime() || 0)
        );

    const totalEntries = feedback.length;

    tbody.innerHTML = "";

    if (!totalEntries) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3">
                    No written feedback for this reporting period.
                </td>
            </tr>
        `;
        return;
    }

    feedback.forEach(record => {
        const tr = document.createElement("tr");

        const date = getTimestamp(record);

        const values = [
            date ? date.toLocaleDateString() : "",
            record[q8Header] ?? "",
            record[q9Header] ?? ""
        ];

        values.forEach(value => {
            const td = document.createElement("td");
            td.textContent = String(value).trim() || "—";
            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });
}
function renderFeedbackTable(records, header, tableId, countId) {
    const tbody = document.getElementById(tableId);
    if (!tbody) return;
    const feedback = header ? records.filter(record => String(record[header] ?? "").trim()) : [];
    setText(countId, `${feedback.length} ${feedback.length === 1 ? "entry" : "entries"}`);
    tbody.innerHTML = "";
    if (!feedback.length) {
        tbody.innerHTML = '<tr><td colspan="2">No written feedback for this reporting period.</td></tr>';
        return;
    }
    feedback.sort((a, b) => (getTimestamp(b)?.getTime() || 0) - (getTimestamp(a)?.getTime() || 0)).forEach(record => {
        const tr = document.createElement("tr");
        const date = getTimestamp(record);
        [date ? date.toLocaleDateString() : "", record[header] ?? ""].forEach(value => {
            const td = document.createElement("td"); td.textContent = String(value); tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
}
function makeChart(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas || typeof Chart === "undefined") return;
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart(canvas, config);
}
document.addEventListener("DOMContentLoaded", () => {
    updatePeriodOptions();
    initializeQuestionNavigator();
    loadDashboard();
});
