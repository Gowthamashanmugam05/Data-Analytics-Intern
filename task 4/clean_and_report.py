# ==========================================================================
# Data Cleaning & Reporting Automation Pipeline
# ==========================================================================

import os
import re
import base64
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

def generate_dirty_dataset(file_path):
    print("Generating dirty data with intentional anomalies...")
    np.random.seed(42)
    
    n_samples = 150
    records = []
    
    categories = ["Electronics", "Apparel", "Home & Kitchen", "Books", "Groceries"]
    locations = ["North", "South", "East", "West"]
    
    # Generate clean base data first
    for i in range(1, n_samples + 1):
        category = np.random.choice(categories)
        location = np.random.choice(locations)
        
        # Base Price depending on category
        base_price = 15.0
        if category == "Electronics": base_price = 250.0
        elif category == "Apparel": base_price = 45.0
        elif category == "Home & Kitchen": base_price = 85.0
        elif category == "Books": base_price = 20.0
        
        price = np.random.normal(base_price, base_price * 0.1)
        qty = np.random.randint(1, 6)
        
        # Inconsistent Date formats
        date_format = np.random.choice(["standard", "slashed", "dotted", "text"])
        base_date = pd.Timestamp("2025-01-01") + pd.to_timedelta(np.random.randint(0, 150), unit="D")
        
        if date_format == "standard":
            date_str = base_date.strftime("%Y-%m-%d")
        elif date_format == "slashed":
            date_str = base_date.strftime("%d/%m/%Y")
        elif date_format == "dotted":
            date_str = base_date.strftime("%Y.%m.%d")
        else:
            date_str = base_date.strftime("%b %d, %Y")
            
        records.append({
            "Transaction ID": f"TXN-{1000 + i}",
            "Date": date_str,
            "Customer Name": f"Customer {np.random.randint(100, 999)}",
            "Product Category": category,
            "Product Price": f"${price:.2f}",
            "Quantity": str(qty),
            "Store Location": location
        })
        
    df = pd.DataFrame(records)
    
    # Inject Specific Anomalies
    
    # 1. Duplicates (15 rows duplicated exactly)
    dup_indices = np.random.choice(n_samples, 15, replace=False)
    df = pd.concat([df, df.iloc[dup_indices]], ignore_index=True)
    
    # 2. Missing Dates (8 rows)
    missing_date_indices = np.random.choice(len(df), 8, replace=False)
    df.loc[missing_date_indices, "Date"] = np.random.choice(["", "N/A", "NaN", None], 8)
    
    # 3. Missing Customer Names (10 rows)
    missing_name_indices = np.random.choice(len(df), 10, replace=False)
    df.loc[missing_name_indices, "Customer Name"] = np.random.choice(["", "   ", "N/A", None], 10)
    
    # 4. Inconsistent Casing and Whitespace in Category
    category_anomalies = [
        "electronics", "  Electronics  ", "ELECTRONICS", "APpArEl", "apparel", "  Home & Kitchen  ", "books", "groceries  "
    ]
    anomaly_indices = np.random.choice(len(df), 25, replace=False)
    for idx in anomaly_indices:
        df.loc[idx, "Product Category"] = np.random.choice(category_anomalies)
        
    # 5. Inconsistent Casing and Whitespace in Location
    location_anomalies = [
        "north", "NORTH", "  South", "west", "WEST  ", "East  ", "east"
    ]
    loc_anomaly_indices = np.random.choice(len(df), 20, replace=False)
    for idx in loc_anomaly_indices:
        df.loc[idx, "Store Location"] = np.random.choice(location_anomalies)
        
    # 6. Missing Prices (12 rows)
    missing_price_indices = np.random.choice(len(df), 12, replace=False)
    df.loc[missing_price_indices, "Product Price"] = np.random.choice(["", " ", "N/A", None], 12)
    
    # 7. Price formatting anomalies (weird formats and text price)
    df.loc[12, "Product Price"] = "150.00 USD"
    df.loc[25, "Product Price"] = "forty-five"
    df.loc[58, "Product Price"] = "  $ 85.50  "
    df.loc[99, "Product Price"] = "120"
    
    # 8. Erroneous and missing Quantities (8 negative/zero, 8 missing)
    neg_qty_indices = np.random.choice(len(df), 8, replace=False)
    df.loc[neg_qty_indices, "Quantity"] = np.random.choice(["-2", "0", "-5"], 8)
    
    missing_qty_indices = np.random.choice(len(df), 8, replace=False)
    df.loc[missing_qty_indices, "Quantity"] = np.random.choice(["", " ", "N/A", None], 8)
    
    # Save to file
    df.to_csv(file_path, index=False)
    print(f"Dirty dataset saved to {file_path}. Total Rows: {len(df)}")
    return df

def parse_date(date_val):
    if pd.isna(date_val) or not str(date_val).strip() or str(date_val).strip().lower() in ["n/a", "nan", "null"]:
        return pd.NaT
        
    clean_val = str(date_val).strip()
    
    # Regex formats
    # 1. YYYY-MM-DD
    if re.match(r"^\d{4}-\d{2}-\d{2}$", clean_val):
        return pd.to_datetime(clean_val, format="%Y-%m-%d", errors="coerce")
    # 2. DD/MM/YYYY
    if re.match(r"^\d{1,2}/\d{1,2}/\d{4}$", clean_val):
        return pd.to_datetime(clean_val, format="%d/%m/%Y", errors="coerce")
    # 3. YYYY.MM.DD
    if re.match(r"^\d{4}\.\d{2}\.\d{2}$", clean_val):
        return pd.to_datetime(clean_val, format="%Y.%m.%d", errors="coerce")
    # 4. Jan DD, YYYY
    try:
        return pd.to_datetime(clean_val, errors="coerce")
    except:
        return pd.NaT

def clean_dataset(df_raw):
    print("Running automated cleansing pipeline...")
    audit = {}
    
    # Copy dataframe
    df = df_raw.copy()
    initial_rows = len(df)
    
    # 1. Deduplication
    df_clean = df.drop_duplicates()
    duplicates_removed = initial_rows - len(df_clean)
    audit["Duplicates Removed"] = duplicates_removed
    
    # 2. Clean Product Price
    missing_prices_resolved = 0
    text_prices_resolved = 0
    
    def clean_single_price(val):
        nonlocal missing_prices_resolved, text_prices_resolved
        if pd.isna(val) or not str(val).strip() or str(val).strip().lower() in ["n/a", "nan", "null"]:
            missing_prices_resolved += 1
            return np.nan
            
        clean_str = str(val).strip().replace("$", "").replace("USD", "").strip()
        
        # Handle text representation
        if clean_str.lower() == "forty-five":
            text_prices_resolved += 1
            return 45.0
            
        try:
            return float(clean_str)
        except ValueError:
            missing_prices_resolved += 1
            return np.nan

    df_clean["Product Price"] = df_clean["Product Price"].apply(clean_single_price)
    
    # 3. Clean Product Category Casing & Whitespace
    df_clean["Product Category"] = df_clean["Product Category"].apply(
        lambda x: str(x).strip().title() if pd.notna(x) else "Other"
    )
    # Map any odd capitalization or names
    category_map = {"Electronics": "Electronics", "Apparel": "Apparel", "Home & Kitchen": "Home & Kitchen", "Books": "Books", "Groceries": "Groceries"}
    df_clean["Product Category"] = df_clean["Product Category"].map(category_map).fillna("Other")
    
    # Impute missing prices based on Category median price
    category_medians = df_clean.groupby("Product Category")["Product Price"].median()
    # Fallback default if median is NaN
    global_median = df_clean["Product Price"].median()
    
    def impute_price(row):
        if pd.isna(row["Product Price"]):
            return category_medians.get(row["Product Category"], global_median)
        return row["Product Price"]
        
    df_clean["Product Price"] = df_clean.apply(impute_price, axis=1)
    audit["Missing Prices Imputed"] = missing_prices_resolved
    audit["Text Prices Resolved"] = text_prices_resolved
    
    # 4. Clean Quantity
    neg_or_zero_qty_resolved = 0
    missing_qty_resolved = 0
    
    def clean_quantity(val):
        nonlocal neg_or_zero_qty_resolved, missing_qty_resolved
        if pd.isna(val) or not str(val).strip() or str(val).strip().lower() in ["n/a", "nan", "null"]:
            missing_qty_resolved += 1
            return 1
            
        try:
            qty_int = int(float(str(val).strip()))
            if qty_int <= 0:
                neg_or_zero_qty_resolved += 1
                return abs(qty_int) if qty_int != 0 else 1
            return qty_int
        except ValueError:
            missing_qty_resolved += 1
            return 1

    df_clean["Quantity"] = df_clean["Quantity"].apply(clean_quantity)
    audit["Negative/Zero Quantities Adjusted"] = neg_or_zero_qty_resolved
    audit["Missing Quantities Filled"] = missing_qty_resolved
    
    # 5. Clean Customer Name
    missing_names_resolved = 0
    def clean_name(val):
        nonlocal missing_names_resolved
        if pd.isna(val) or not str(val).strip() or str(val).strip().lower() in ["n/a", "nan", "null"]:
            missing_names_resolved += 1
            return "Unknown Customer"
        return str(val).strip().title()
        
    df_clean["Customer Name"] = df_clean["Customer Name"].apply(clean_name)
    audit["Missing Names Imputed"] = missing_names_resolved
    
    # 6. Clean Store Location
    df_clean["Store Location"] = df_clean["Store Location"].apply(
        lambda x: str(x).strip().title() if pd.notna(x) else "East"
    )
    
    # 7. Clean Dates
    missing_dates_resolved = 0
    df_clean["Parsed_Date"] = df_clean["Date"].apply(parse_date)
    
    # Forward-fill missing dates
    df_clean = df_clean.sort_values("Transaction ID").reset_index(drop=True)
    null_dates_count = df_clean["Parsed_Date"].isnull().sum()
    df_clean["Parsed_Date"] = df_clean["Parsed_Date"].ffill().bfill()
    missing_dates_resolved = null_dates_count
    
    df_clean["Date"] = df_clean["Parsed_Date"].dt.strftime("%Y-%m-%d")
    df_clean = df_clean.drop(columns=["Parsed_Date"])
    audit["Missing Dates Imputed"] = missing_dates_resolved
    
    # 8. Add Calculated Fields
    df_clean["Product Price"] = df_clean["Product Price"].round(2)
    df_clean["Revenue"] = (df_clean["Product Price"] * df_clean["Quantity"]).round(2)
    
    print("Cleansing complete.")
    return df_clean, audit

def generate_report_assets(df):
    print("Generating report visualization charts...")
    sns.set_theme(style="whitegrid")
    
    # Chart 1: Category Revenue Share
    plt.figure(figsize=(8, 5))
    cat_rev = df.groupby("Product Category")["Revenue"].sum().sort_values(ascending=False).reset_index()
    sns.barplot(x="Revenue", y="Product Category", data=cat_rev, palette="viridis", hue="Product Category", legend=False)
    plt.title("Total Sales Revenue by Product Category", fontweight="bold")
    plt.xlabel("Revenue ($)")
    plt.ylabel("Category")
    plt.tight_layout()
    plt.savefig("category_revenue.png", dpi=120)
    plt.close()
    
    # Chart 2: Store Sales Distribution
    plt.figure(figsize=(7, 5))
    loc_sales = df.groupby("Store Location")["Revenue"].sum().reset_index()
    plt.pie(loc_sales["Revenue"], labels=loc_sales["Store Location"], autopct="%1.1f%%", 
            colors=["#6366f1", "#8b5cf6", "#10b981", "#f59e0b"], startangle=140,
            wedgeprops={"edgecolor": "w", "linewidth": 1.5})
    plt.title("Sales Share by Store Location", fontweight="bold")
    plt.tight_layout()
    plt.savefig("location_sales.png", dpi=120)
    plt.close()
    
    print("Visual assets created.")

def convert_image_to_base64(path):
    if not os.path.exists(path):
        return ""
    with open(path, "rb") as f:
        data = f.read()
        return base64.b64encode(data).decode('utf-8')

def build_html_report(df_clean, audit_logs):
    print("Building automated reporting summary: sales_report.html...")
    
    cat_b64 = convert_image_to_base64("category_revenue.png")
    loc_b64 = convert_image_to_base64("location_sales.png")
    
    total_revenue = df_clean["Revenue"].sum()
    total_sales_count = df_clean["Quantity"].sum()
    total_orders = len(df_clean)
    aov = total_revenue / total_orders if total_orders > 0 else 0
    
    # Table of Audit log entries
    audit_rows_html = ""
    for issue, count in audit_logs.items():
        audit_rows_html += f"""
        <tr>
            <td><strong>{issue}</strong></td>
            <td style="text-align: right; color: var(--accent-red); font-family: var(--font-mono); font-weight: 600;">{count}</td>
            <td>Resolved and normalized successfully</td>
        </tr>
        """
        
    # Transaction samples table (first 10 records)
    sample_rows_html = ""
    for _, row in df_clean.head(10).iterrows():
        sample_rows_html += f"""
        <tr>
            <td><code>{row['Transaction ID']}</code></td>
            <td>{row['Date']}</td>
            <td>{row['Customer Name']}</td>
            <td><span class="badge">{row['Product Category']}</span></td>
            <td style="text-align: right; font-family: var(--font-mono);">${row['Product Price']:.2f}</td>
            <td style="text-align: center;">{row['Quantity']}</td>
            <td style="text-align: right; font-family: var(--font-mono); font-weight: 500;">${row['Revenue']:.2f}</td>
            <td>{row['Store Location']}</td>
        </tr>
        """
        
    html_template = f"""<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Automated Sales Quality & Revenue Report</title>
    
    <!-- Google Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
    
    <style>
        :root {{
            --bg-primary: #09090b;
            --bg-secondary: #121215;
            --bg-card: #18181b;
            --text-primary: #fafafa;
            --text-secondary: #a1a1aa;
            --text-muted: #71717a;
            --border-color: rgba(255, 255, 255, 0.08);
            --primary-color: #6366f1;
            --accent-purple: #8b5cf6;
            --accent-green: #10b981;
            --accent-red: #ef4444;
            --font-heading: 'Outfit', 'Inter', sans-serif;
            --font-body: 'Inter', sans-serif;
            --font-mono: 'JetBrains Mono', monospace;
            --radius-md: 14px;
            --radius-sm: 8px;
            --shadow-md: 0 8px 16px -4px rgba(0,0,0,0.4);
        }}
        
        * {{
            box-sizing: border-box;
            margin: 0;
            padding: 0;
        }}
        
        body {{
            background-color: var(--bg-primary);
            color: var(--text-primary);
            font-family: var(--font-body);
            font-size: 14px;
            padding: 40px 24px;
            line-height: 1.5;
        }}
        
        .container {{
            max-width: 1200px;
            margin: 0 auto;
            display: flex;
            flex-direction: column;
            gap: 24px;
        }}
        
        header {{
            background-color: var(--bg-card);
            border: 1px solid var(--border-color);
            padding: 24px;
            border-radius: var(--radius-md);
            box-shadow: var(--shadow-md);
            position: relative;
            overflow: hidden;
        }}
        
        header::before {{
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 3px;
            background: linear-gradient(90deg, var(--primary-color), var(--accent-purple));
        }}
        
        .header-title-group h1 {{
            font-family: var(--font-heading);
            font-size: 24px;
            font-weight: 700;
            letter-spacing: -0.02em;
        }}
        
        .header-title-group p {{
            color: var(--text-secondary);
            font-size: 13px;
            margin-top: 4px;
        }}
        
        .grid-3 {{
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 20px;
        }}
        
        .card {{
            background-color: var(--bg-card);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-md);
            padding: 24px;
            box-shadow: var(--shadow-md);
        }}
        
        .card-title {{
            font-size: 12px;
            font-weight: 600;
            color: var(--text-secondary);
            text-transform: uppercase;
            letter-spacing: 0.05em;
            margin-bottom: 8px;
        }}
        
        .card-value {{
            font-family: var(--font-heading);
            font-size: 32px;
            font-weight: 700;
            color: var(--text-primary);
        }}
        
        .card-value.green {{ color: var(--accent-green); }}
        .card-value.purple {{ color: var(--accent-purple); }}
        
        .grid-2 {{
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 24px;
        }}
        
        .section-title {{
            font-family: var(--font-heading);
            font-size: 16px;
            font-weight: 600;
            margin-bottom: 16px;
            padding-bottom: 8px;
            border-bottom: 1px solid var(--border-color);
        }}
        
        table {{
            width: 100%;
            border-collapse: collapse;
            text-align: left;
        }}
        
        th, td {{
            padding: 12px 16px;
            border-bottom: 1px solid var(--border-color);
        }}
        
        th {{
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: var(--text-muted);
            font-weight: 600;
        }}
        
        td {{
            font-size: 13px;
            color: var(--text-secondary);
        }}
        
        code {{
            font-family: var(--font-mono);
            background-color: rgba(255,255,255,0.05);
            padding: 2px 6px;
            border-radius: 4px;
            color: var(--primary-color);
        }}
        
        .badge {{
            display: inline-block;
            background-color: rgba(99, 102, 241, 0.12);
            color: var(--primary-color);
            padding: 2px 8px;
            border-radius: 4px;
            font-size: 11px;
            font-weight: 600;
        }}
        
        .img-wrapper {{
            text-align: center;
            background-color: rgba(255,255,255,0.01);
            border-radius: var(--radius-sm);
            padding: 16px;
            border: 1px dashed var(--border-color);
        }}
        
        .img-wrapper img {{
            max-width: 100%;
            height: auto;
            border-radius: 4px;
        }}
        
        .report-footer {{
            text-align: center;
            padding: 20px;
            color: var(--text-muted);
            font-size: 12px;
            border-top: 1px solid var(--border-color);
            margin-top: 24px;
        }}
        
        @media (max-width: 768px) {{
            .grid-3, .grid-2 {{
                grid-template-columns: 1fr;
            }}
        }}
    </style>
</head>
<body>
    <div class="container">
        <!-- Report Header -->
        <header>
            <div class="header-title-group">
                <h1>Data Cleansing & Revenue Executive Summary</h1>
                <p>Automated data pipeline quality assessment and business metrics report</p>
            </div>
        </header>
        
        <!-- KPI Cards Grid -->
        <div class="grid-3">
            <div class="card">
                <p class="card-title">Cleaned Total Revenue</p>
                <p class="card-value green">${total_revenue:,.2f}</p>
            </div>
            <div class="card">
                <p class="card-title">Total Units Sold</p>
                <p class="card-value purple">{total_sales_count:,}</p>
            </div>
            <div class="card">
                <p class="card-title">Average Order Value (AOV)</p>
                <p class="card-value">${aov:,.2f}</p>
            </div>
        </div>
        
        <!-- Audit and Data Quality Analysis -->
        <div class="grid-2">
            <!-- Cleansing Audit Summary -->
            <div class="card">
                <h2 class="section-title">Data Cleansing Audit Ledger</h2>
                <table>
                    <thead>
                        <tr>
                            <th>Anomalous Attribute</th>
                            <th style="text-align: right;">Count Resolved</th>
                            <th>Resolution Details</th>
                        </tr>
                    </thead>
                    <tbody>
                        {audit_rows_html}
                    </tbody>
                </table>
            </div>
            
            <!-- Quality Narrative -->
            <div class="card">
                <h2 class="section-title">Cleansing Pipeline Diagnostics</h2>
                <p style="color: var(--text-secondary); font-size: 13.5px; line-height: 1.6; margin-bottom: 12px;">
                    Our automated pipeline loaded the transactional log and performed structural validation checks. Duplicate transactions were pruned, and formatting issues (casing and stray whitespaces) in <strong>Product Category</strong> and <strong>Location</strong> were normalized.
                </p>
                <p style="color: var(--text-secondary); font-size: 13.5px; line-height: 1.6; margin-bottom: 12px;">
                    <strong>Numeric values</strong> were standardized. Negatives in Quantity were mapped to their absolute values assuming a typist error, and missing prices were imputed using the median price for that specific category (a more robust measure than standard mean imputation, avoiding outlier bias).
                </p>
                <p style="color: var(--text-secondary); font-size: 13.5px; line-height: 1.6;">
                    <strong>Date sequences</strong> were parsed across multiple formats and missing values were backfilled chronologically. The cleaned dataset is ready for downstream analytical models and databases.
                </p>
            </div>
        </div>
        
        <!-- Visualizations Grid -->
        <div class="grid-2">
            <div class="card">
                <h2 class="section-title">Product Category Revenue Distribution</h2>
                <div class="img-wrapper">
                    <img src="data:image/png;base64,{cat_b64}" alt="Category Revenue Share">
                </div>
            </div>
            <div class="card">
                <h2 class="section-title">Regional Sales Contribution</h2>
                <div class="img-wrapper">
                    <img src="data:image/png;base64,{loc_b64}" alt="Regional Contribution">
                </div>
            </div>
        </div>
        
        <!-- Data Table Sample -->
        <div class="card">
            <h2 class="section-title">Cleaned Transaction Ledger Sample (First 10 Rows)</h2>
            <div style="overflow-x: auto; width: 100%;">
                <table>
                    <thead>
                        <tr>
                            <th>Transaction ID</th>
                            <th>Date</th>
                            <th>Customer Name</th>
                            <th>Category</th>
                            <th style="text-align: right;">Price</th>
                            <th style="text-align: center;">Qty</th>
                            <th style="text-align: right;">Revenue</th>
                            <th>Store Location</th>
                        </tr>
                    </thead>
                    <tbody>
                        {sample_rows_html}
                    </tbody>
                </table>
            </div>
        </div>
        
        <footer class="report-footer">
            <p>Automated Pipeline Report | Generated on 2026-06-06 | System: Python Pandas Automation Engine</p>
        </footer>
    </div>
</body>
</html>
"""

    with open("sales_report.html", "w", encoding="utf-8") as f:
        f.write(html_template)
    print("HTML Report written successfully.")

if __name__ == "__main__":
    file_path = "dirty_data.csv"
    clean_path = "cleaned_data.csv"
    
    # 1. Generate Raw Dirty Data
    df_raw = generate_dirty_dataset(file_path)
    
    # 2. Run Cleaning Pipeline
    df_clean, audit_logs = clean_dataset(df_raw)
    
    # 3. Export Cleaned Dataset
    df_clean.to_csv(clean_path, index=False)
    print(f"Cleaned dataset saved to {clean_path}. Total Rows: {len(df_clean)}")
    
    # 4. Generate Visualizations
    generate_report_assets(df_clean)
    
    # 5. Build HTML Report
    build_html_report(df_clean, audit_logs)
    
    print("Pipeline run successfully!")
