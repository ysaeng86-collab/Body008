/* ==========================================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : แสดงสินค้า + กรองตาม mood
   - order.html   : เติมฟอร์มจาก URL + ส่งออเดอร์ไป Apps Script
   - admin.html   : แสดงรายการสั่งซื้อจาก Google Sheets (CSV)
   ========================================================================== */

(function () {
  "use strict";

  /* ---------- Config ---------- */
  var ORDER_ENDPOINT =
    "https://script.google.com/macros/s/AKfycbyDoKxvku2qAnkXX3jOIqAmsqntKVU6O2a25p78IDtqOOuowd5wr9Jwy3o1k7vUxS_fNA/exec";

  var ORDERS_CSV_URL =
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vSU163EeWDxvZjf0SDL3G9SbsJw1L9DYy9zaBX5rEDGPkmGmPlDV7ZB5J_3NZ_EblxoiEQt6thhaSR5/pub?gid=0&single=true&output=csv";

  var MOODS = [
    { key: "all", label: "ทั้งหมด" },
    { key: "fresh", label: "Fresh" },
    { key: "sweet", label: "Sweet" },
    { key: "confident", label: "Confident" },
    { key: "romance", label: "Romance" }
  ];

  /* ---------- Helpers ---------- */
  function $(selector) {
    return document.querySelector(selector);
  }

  function formatPrice(n) {
    return Number(n).toLocaleString("th-TH") + " บาท";
  }

  /* สร้าง element แบบปลอดภัย (ใช้ textContent ไม่ใช้ innerHTML) */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  /* ==========================================================================
     1) product.html
     ========================================================================== */
  function initProductPage() {
    var list = $("#product-list");
    var bar = $("#filter-bar");
    if (!list || !bar) return;

    var products = [];
    var currentMood = "all";

    function buildFilterBar() {
      bar.textContent = "";
      MOODS.forEach(function (m) {
        var btn = el("button", "chip");
        btn.type = "button";
        btn.dataset.mood = m.key;
        if (m.key !== "all") {
          var dot = el("span", "mood-dot");
          btn.dataset.moodScope = m.key;
          btn.setAttribute("data-mood", m.key);
          btn.appendChild(dot);
        }
        btn.appendChild(document.createTextNode(m.label));
        btn.addEventListener("click", function () {
          setMood(m.key);
        });
        bar.appendChild(btn);
      });
    }

    function updateFilterState() {
      bar.querySelectorAll(".chip").forEach(function (btn) {
        var active = btn.dataset.mood === currentMood;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }

    function buildItemName(p) {
      return p.size ? p.name + " " + p.size : p.name;
    }

    function buildOrderUrl(p) {
      var params = new URLSearchParams();
      params.set("item", buildItemName(p));
      params.set("price", String(p.price));
      return "order.html?" + params.toString();
    }

    function buildCard(p) {
      var card = el("article", "product-card");
      card.dataset.mood = p.mood;

      var media = el("div", "product-card__media");
      var img = el("img");
      img.src = p.image;
      img.alt = p.name;
      img.loading = "lazy";
      media.appendChild(img);

      var body = el("div", "product-card__body");

      var meta = el("div", "product-card__meta");
      meta.appendChild(el("span", "mood-dot"));
      meta.appendChild(
        el("span", "", p.size ? p.size : p.type === "rollon" ? "โรลออน" : "")
      );

      var title = el("h3", "product-card__title", p.name);

      var footer = el("div", "product-card__footer");
      footer.appendChild(el("span", "price", formatPrice(p.price)));

      var buy = el("a", "btn btn--gold btn--small", "สั่งซื้อ");
      buy.href = buildOrderUrl(p);
      footer.appendChild(buy);

      body.appendChild(meta);
      body.appendChild(title);
      body.appendChild(footer);

      card.appendChild(media);
      card.appendChild(body);
      return card;
    }

    function render() {
      list.textContent = "";
      var shown = products.filter(function (p) {
        return currentMood === "all" || p.mood === currentMood;
      });

      if (shown.length === 0) {
        list.appendChild(el("p", "", "ไม่พบสินค้าในหมวดนี้"));
        return;
      }
      shown.forEach(function (p) {
        list.appendChild(buildCard(p));
      });
    }

    function setMood(mood) {
      currentMood = mood;
      updateFilterState();
      render();
    }

    function getMoodFromUrl() {
      var m = new URLSearchParams(window.location.search).get("mood");
      if (!m) return "all";
      m = m.toLowerCase();
      var valid = MOODS.some(function (x) {
        return x.key === m;
      });
      return valid ? m : "all";
    }

    buildFilterBar();

    fetch("products.json")
      .then(function (res) {
        if (!res.ok) throw new Error("โหลด products.json ไม่สำเร็จ");
        return res.json();
      })
      .then(function (data) {
        products = data;
        setMood(getMoodFromUrl());
      })
      .catch(function (error) {
        console.error(error);
        list.textContent = "";
        list.appendChild(el("p", "", "ไม่สามารถโหลดสินค้าได้ กรุณาลองใหม่อีกครั้ง"));
      });
  }

  /* ==========================================================================
     2) order.html
     ========================================================================== */
  function initOrderPage() {
    var form = $("#orderForm");
    if (!form) return;

    /* เติมชื่อสินค้าและราคาจาก URL parameter ทันทีที่โหลดหน้า */
    var params = new URLSearchParams(window.location.search);
    var item = params.get("item");
    var price = params.get("price");

    var itemsField = $("#items");
    var totalField = $("#total");

    if (itemsField && item) itemsField.value = item;
    if (totalField && price) totalField.value = price;

    /* ส่งออเดอร์ */
    form.addEventListener("submit", function (e) {
      e.preventDefault();

      var payload = {
        customerName: $("#customerName").value.trim(),
        contact: $("#contact").value.trim(),
        items: $("#items").value.trim(),
        total: $("#total").value.trim(),
        note: $("#note") ? $("#note").value.trim() : ""
      };

      var submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;

      fetch(ORDER_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(payload)
      })
        .then(() => {
          window.location.href = "thankyou.html";
        })
        .catch((error) => {
          console.error(error);
          alert("เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
          if (submitBtn) submitBtn.disabled = false;
        });
    });
  }

  /* ==========================================================================
     3) admin.html
     ========================================================================== */

  /* CSV parser (รองรับ quote, เครื่องหมาย "" ใน quote, และขึ้นบรรทัดใหม่ในช่อง) */
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;

    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // ตัด BOM

    for (var i = 0; i < text.length; i++) {
      var ch = text[i];

      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }

    // แถวสุดท้าย (กรณีไฟล์ไม่ลงท้ายด้วยขึ้นบรรทัดใหม่)
    if (field !== "" || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    return rows;
  }

  function initAdminPage() {
    var tbody = $("#ordersTable tbody");
    if (!tbody) return;

    var COLS = 6; // วันเวลา, ชื่อลูกค้า, เบอร์โทร/Line, รายการสินค้า, จำนวนเงินรวม, หมายเหตุ

    function showMessage(message) {
      tbody.textContent = "";
      var tr = el("tr");
      var td = el("td", "", message);
      td.colSpan = COLS;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }

    showMessage("กำลังโหลดข้อมูล...");

    fetch(ORDERS_CSV_URL, { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("โหลดข้อมูลออเดอร์ไม่สำเร็จ");
        return res.text();
      })
      .then(function (text) {
        var rows = parseCSV(text);

        // ตัดแถวหัวตารางออก และตัดแถวว่าง
        var data = rows.slice(1).filter(function (r) {
          return r.some(function (cell) {
            return cell.trim() !== "";
          });
        });

        if (data.length === 0) {
          showMessage("ยังไม่มีรายการสั่งซื้อ");
          return;
        }

        // ชีตเพิ่มแถวใหม่ต่อท้ายเสมอ → กลับลำดับให้รายการล่าสุดขึ้นก่อน
        data.reverse();

        tbody.textContent = "";
        data.forEach(function (r) {
          var tr = el("tr");
          for (var c = 0; c < COLS; c++) {
            tr.appendChild(el("td", "", r[c] !== undefined ? r[c] : ""));
          }
          tbody.appendChild(tr);
        });
      })
      .catch(function (error) {
        console.error(error);
        showMessage("ไม่สามารถโหลดข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
      });
  }

  /* ---------- Init ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    initProductPage();
    initOrderPage();
    initAdminPage();
  });
})();
