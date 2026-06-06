/* ==========================================================================
   Sales & Revenue Analysis Dashboard - Application Controller
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // State Management
    const state = {
        rawData: [],
        filteredData: [],
        filters: {
            category: 'all',
            region: 'all',
            payment: 'all',
            startDate: '',
            endDate: ''
        },
        table: {
            currentPage: 1,
            pageSize: 10,
            sortColumn: 'Date',
            sortDirection: 'desc',
            searchQuery: ''
        },
        theme: 'dark'
    };

    // Chart.js references
    const charts = {
        trend: null,
        category: null,
        products: null,
        region: null
    };

    // Initialize Lucide Icons
    lucide.createIcons();

    // DOM Elements Cache
    const el = {
        themeToggleBtn: document.getElementById('theme-toggle-btn'),
        sampleDataBtn: document.getElementById('sample-data-btn'),
        welcomeSampleBtn: document.getElementById('welcome-sample-btn'),
        welcomeUploadBtn: document.getElementById('welcome-upload-btn'),
        fileUploadInput: document.getElementById('file-upload-input'),
        dragDropZone: document.getElementById('drag-drop-zone'),
        welcomePanel: document.getElementById('welcome-panel'),
        dashboardGrid: document.getElementById('dashboard-grid'),
        
        // Filters
        filterCategory: document.getElementById('filter-category'),
        filterRegion: document.getElementById('filter-region'),
        filterPayment: document.getElementById('filter-payment'),
        filterStartDate: document.getElementById('filter-start-date'),
        filterEndDate: document.getElementById('filter-end-date'),
        clearFiltersBtn: document.getElementById('clear-filters-btn'),
        
        // KPIs
        kpiRevenue: document.getElementById('kpi-revenue'),
        kpiOrders: document.getElementById('kpi-orders'),
        kpiUnits: document.getElementById('kpi-units'),
        kpiAov: document.getElementById('kpi-aov'),
        
        // KPI trends
        kpiRevenueTrend: document.getElementById('kpi-revenue-trend'),
        kpiOrdersTrend: document.getElementById('kpi-orders-trend'),
        kpiUnitsTrend: document.getElementById('kpi-units-trend'),
        kpiAovTrend: document.getElementById('kpi-aov-trend'),
        
        // Table
        tableSearchInput: document.getElementById('table-search-input'),
        exportCsvBtn: document.getElementById('export-csv-btn'),
        salesTableBody: document.getElementById('sales-table-body'),
        tablePageInfo: document.getElementById('table-page-info'),
        prevPageBtn: document.getElementById('prev-page-btn'),
        nextPageBtn: document.getElementById('next-page-btn'),
        tableHeaders: document.querySelectorAll('#sales-table th.sortable'),
        
        // Toast
        toastContainer: document.getElementById('toast-container')
    };

    // ==========================================================================
    // Theme Management
    // ==========================================================================
    function initTheme() {
        const savedTheme = localStorage.getItem('theme') || 'dark';
        setTheme(savedTheme);
    }

    function setTheme(themeName) {
        state.theme = themeName;
        document.documentElement.setAttribute('data-theme', themeName);
        localStorage.setItem('theme', themeName);
        updateChartThemes();
    }

    el.themeToggleBtn.addEventListener('click', () => {
        const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
        setTheme(nextTheme);
        showToast(`Switched to ${nextTheme} theme`, 'info');
    });

    // ==========================================================================
    // Toast Notifications
    // ==========================================================================
    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let iconName = 'info';
        if (type === 'success') iconName = 'check-circle';
        if (type === 'error') iconName = 'alert-triangle';
        
        toast.innerHTML = `
            <i data-lucide="${iconName}"></i>
            <span>${message}</span>
        `;
        
        el.toastContainer.appendChild(toast);
        lucide.createIcons({ attrs: { class: 'toast-icon' } });
        
        // Auto-remove toast after transition completes
        setTimeout(() => {
            toast.remove();
        }, 4000);
    }

    // ==========================================================================
    // Data Loading & File Parsing
    // ==========================================================================
    async function loadSampleData() {
        try {
            const response = await fetch('sample_data.csv');
            if (!response.ok) throw new Error('Failed to fetch sample_data.csv');
            const csvText = await response.text();
            processRawCSV(csvText);
            showToast('Sample dataset loaded successfully!', 'success');
        } catch (error) {
            console.error(error);
            showToast('Could not load local sample file. Generating fallback data...', 'info');
            loadFallbackData();
        }
    }

    function loadFallbackData() {
        // High quality backup data if CSV fetch fails
        const backupCSV = `Order ID,Date,Customer Name,Product Name,Category,Revenue,Units Sold,Region,Payment Method
ORD101,2026-05-01,Tony Stark,Arc Reactor,Electronics,1200.00,2,South,Crypto
ORD102,2026-05-02,Steve Rogers,Shield Replica,Sports & Outdoors,250.00,1,East,Credit Card
ORD103,2026-05-03,Bruce Banner,Stretch Pants,Apparel,45.00,1,West,PayPal
ORD104,2026-05-05,Natasha Romanoff,Spy Kit,Electronics,680.00,2,North,Bank Transfer
ORD105,2026-05-10,Clint Barton,Arrows Set,Sports & Outdoors,120.00,3,East,Credit Card
ORD106,2026-05-15,Thor Odinson,Hammer Replica,Home & Kitchen,499.00,1,North,Crypto
ORD107,2026-05-20,Wanda Maximoff,Mind Gems,Books,95.00,1,South,PayPal
ORD108,2026-05-22,Peter Parker,Camera lens,Electronics,350.00,1,West,Credit Card
ORD109,2026-05-28,Stephen Strange,Magic Cloak,Apparel,800.00,1,East,Bank Transfer
ORD110,2026-06-01,Scott Lang,Quantum Suit,Apparel,300.00,3,West,Credit Card
ORD111,2026-06-02,Carol Danvers,Leather Jacket,Apparel,180.00,1,North,PayPal
ORD112,2026-06-03,T'Challa,Vibranium Ring,Electronics,950.00,2,South,Crypto
ORD113,2026-06-04,Nick Fury,Eyepatch Premium,Apparel,15.00,1,East,Credit Card
ORD114,2026-06-05,Peter Quill,Retro Walkman,Electronics,199.00,1,West,PayPal`;
        processRawCSV(backupCSV);
        showToast('Generated fallback dataset successfully', 'success');
    }

    function processRawCSV(csvText) {
        const parsed = parseCSV(csvText);
        handleLoadedData(parsed);
    }

    function parseCSV(text) {
        const lines = text.split(/\r?\n/);
        if (lines.length === 0) return [];
        
        // Find header row and clean quote signs
        const headers = lines[0].split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
        const data = [];
        
        for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue;
            
            const row = [];
            let inQuotes = false;
            let currentToken = '';
            
            for (let j = 0; j < line.length; j++) {
                const char = line[j];
                if (char === '"' || char === "'") {
                    inQuotes = !inQuotes;
                } else if (char === ',' && !inQuotes) {
                    row.push(currentToken.trim().replace(/^["']|["']$/g, ''));
                    currentToken = '';
                } else {
                    currentToken += char;
                }
            }
            row.push(currentToken.trim().replace(/^["']|["']$/g, ''));
            
            if (row.length >= headers.length) {
                const record = {};
                headers.forEach((h, idx) => {
                    record[h] = row[idx];
                });
                data.push(record);
            }
        }
        return data;
    }

    function parseExcel(file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const jsonData = XLSX.utils.sheet_to_json(worksheet);
                
                if (jsonData.length === 0) {
                    showToast('Excel file is empty!', 'error');
                    return;
                }
                
                // Process keys to match standard columns
                const normalized = normalizeDataKeys(jsonData);
                handleLoadedData(normalized);
                showToast(`Successfully imported ${normalized.length} records from Excel`, 'success');
            } catch (err) {
                console.error(err);
                showToast('Error parsing Excel file. Make sure file format is valid.', 'error');
            }
        };
        reader.readAsArrayBuffer(file);
    }

    function normalizeDataKeys(dataList) {
        // Standardize headers: maps headers like "order_id", "total_revenue", "date_of_purchase" to standard headers
        const keyMap = {
            'order id': 'Order ID', 'id': 'Order ID', 'order_id': 'Order ID',
            'date': 'Date', 'order date': 'Date', 'order_date': 'Date',
            'customer': 'Customer Name', 'customer name': 'Customer Name', 'customer_name': 'Customer Name',
            'product': 'Product Name', 'product name': 'Product Name', 'product_name': 'Product Name',
            'category': 'Category', 'product_category': 'Category',
            'revenue': 'Revenue', 'sales': 'Revenue', 'amount': 'Revenue', 'price': 'Revenue', 'total_revenue': 'Revenue',
            'units': 'Units Sold', 'units sold': 'Units Sold', 'qty': 'Units Sold', 'quantity': 'Units Sold', 'units_sold': 'Units Sold',
            'region': 'Region',
            'payment': 'Payment Method', 'payment method': 'Payment Method', 'payment_method': 'Payment Method'
        };

        return dataList.map(row => {
            const normalized = {};
            // Copy default empty fields
            normalized['Order ID'] = `ORD${Math.floor(Math.random() * 10000)}`;
            normalized['Date'] = new Date().toISOString().split('T')[0];
            normalized['Customer Name'] = 'Unknown Customer';
            normalized['Product Name'] = 'Unknown Product';
            normalized['Category'] = 'Other';
            normalized['Revenue'] = 0;
            normalized['Units Sold'] = 1;
            normalized['Region'] = 'East';
            normalized['Payment Method'] = 'Credit Card';

            // Match keys case-insensitively
            Object.keys(row).forEach(originalKey => {
                const cleanKey = originalKey.trim().toLowerCase();
                const matchedStandardKey = keyMap[cleanKey];
                if (matchedStandardKey) {
                    normalized[matchedStandardKey] = row[originalKey];
                } else if (originalKey === 'Category' || originalKey === 'Region') {
                    normalized[originalKey] = row[originalKey];
                }
            });
            return normalized;
        });
    }

    function handleLoadedData(parsedRecords) {
        // Data Normalization (ensure types and default formatting)
        state.rawData = parsedRecords.map(item => {
            // Clean numbers
            let rev = parseFloat(String(item.Revenue).replace(/[$,]/g, ''));
            if (isNaN(rev)) rev = 0;
            
            let units = parseInt(String(item['Units Sold']).replace(/,/g, ''), 10);
            if (isNaN(units)) units = 1;
            
            // Clean Date
            let dateStr = item.Date;
            if (typeof dateStr === 'number') {
                // Handle Excel numeric date serials
                const dateObj = XLSX.SSF.parse_date_code(dateStr);
                const m = String(dateObj.m).padStart(2, '0');
                const d = String(dateObj.d).padStart(2, '0');
                dateStr = `${dateObj.y}-${m}-${d}`;
            } else if (dateStr) {
                // Ensure YYYY-MM-DD
                const cleanDateStr = String(dateStr).trim();
                const tryDate = new Date(cleanDateStr);
                if (!isNaN(tryDate.getTime())) {
                    dateStr = tryDate.toISOString().split('T')[0];
                }
            }
            
            return {
                orderId: String(item['Order ID'] || item.orderId || '').trim(),
                date: dateStr || new Date().toISOString().split('T')[0],
                customerName: String(item['Customer Name'] || item.customerName || 'Anonymous').trim(),
                productName: String(item['Product Name'] || item.productName || 'Unspecified').trim(),
                category: String(item.Category || item.category || 'Other').trim(),
                revenue: rev,
                unitsSold: units,
                region: String(item.Region || item.region || 'East').trim(),
                paymentMethod: String(item['Payment Method'] || item.paymentMethod || 'Credit Card').trim()
            };
        });

        // Initialize dynamic filters dropdowns based on new dataset
        populateFilters();
        
        // Reset states
        resetFilterInputs();
        state.table.currentPage = 1;
        state.table.searchQuery = '';
        el.tableSearchInput.value = '';

        // Switch panel visibility
        el.welcomePanel.classList.add('hidden');
        el.dashboardGrid.classList.remove('hidden');

        // Apply filters & draw UI
        applyFilters();
    }

    // ==========================================================================
    // Slicers & Dropdown Population
    // ==========================================================================
    function populateFilters() {
        const categories = new Set();
        const regions = new Set();
        const payments = new Set();
        let minDate = '';
        let maxDate = '';

        state.rawData.forEach(item => {
            if (item.category) categories.add(item.category);
            if (item.region) regions.add(item.region);
            if (item.paymentMethod) payments.add(item.paymentMethod);
            
            if (!minDate || item.date < minDate) minDate = item.date;
            if (!maxDate || item.date > maxDate) maxDate = item.date;
        });

        // Category options
        el.filterCategory.innerHTML = '<option value="all">All Categories</option>';
        [...categories].sort().forEach(cat => {
            el.filterCategory.innerHTML += `<option value="${cat}">${cat}</option>`;
        });

        // Region options
        el.filterRegion.innerHTML = '<option value="all">All Regions</option>';
        [...regions].sort().forEach(reg => {
            el.filterRegion.innerHTML += `<option value="${reg}">${reg}</option>`;
        });

        // Payment Method options
        el.filterPayment.innerHTML = '<option value="all">All Payments</option>';
        [...payments].sort().forEach(pay => {
            el.filterPayment.innerHTML += `<option value="${pay}">${pay}</option>`;
        });

        // Date boundaries
        el.filterStartDate.value = minDate;
        el.filterEndDate.value = maxDate;
        el.filterStartDate.min = minDate;
        el.filterStartDate.max = maxDate;
        el.filterEndDate.min = minDate;
        el.filterEndDate.max = maxDate;

        state.filters.startDate = minDate;
        state.filters.endDate = maxDate;
    }

    function resetFilterInputs() {
        el.filterCategory.value = 'all';
        el.filterRegion.value = 'all';
        el.filterPayment.value = 'all';
        
        state.filters = {
            category: 'all',
            region: 'all',
            payment: 'all',
            startDate: el.filterStartDate.min,
            endDate: el.filterEndDate.max
        };
        
        el.filterStartDate.value = state.filters.startDate;
        el.filterEndDate.value = state.filters.endDate;
    }

    // ==========================================================================
    // Filtering Logic
    // ==========================================================================
    function applyFilters() {
        state.filteredData = state.rawData.filter(item => {
            // Category filter
            if (state.filters.category !== 'all' && item.category !== state.filters.category) return false;
            // Region filter
            if (state.filters.region !== 'all' && item.region !== state.filters.region) return false;
            // Payment method filter
            if (state.filters.payment !== 'all' && item.paymentMethod !== state.filters.payment) return false;
            // Date bounds
            if (state.filters.startDate && item.date < state.filters.startDate) return false;
            if (state.filters.endDate && item.date > state.filters.endDate) return false;
            
            // Search query text matching
            if (state.table.searchQuery) {
                const query = state.table.searchQuery.toLowerCase();
                const matchCustomer = item.customerName.toLowerCase().includes(query);
                const matchProduct = item.productName.toLowerCase().includes(query);
                const matchOrderId = item.orderId.toLowerCase().includes(query);
                if (!matchCustomer && !matchProduct && !matchOrderId) return false;
            }

            return true;
        });

        // Sort data before rendering
        sortFilteredData();

        // Recompute analytics and update dashboard components
        calculateKPIs();
        renderCharts();
        renderTable();
    }

    // Event listeners for Filters
    el.filterCategory.addEventListener('change', (e) => {
        state.filters.category = e.target.value;
        state.table.currentPage = 1;
        applyFilters();
    });
    
    el.filterRegion.addEventListener('change', (e) => {
        state.filters.region = e.target.value;
        state.table.currentPage = 1;
        applyFilters();
    });

    el.filterPayment.addEventListener('change', (e) => {
        state.filters.payment = e.target.value;
        state.table.currentPage = 1;
        applyFilters();
    });

    el.filterStartDate.addEventListener('change', (e) => {
        state.filters.startDate = e.target.value;
        state.table.currentPage = 1;
        applyFilters();
    });

    el.filterEndDate.addEventListener('change', (e) => {
        state.filters.endDate = e.target.value;
        state.table.currentPage = 1;
        applyFilters();
    });

    el.clearFiltersBtn.addEventListener('click', () => {
        resetFilterInputs();
        state.table.currentPage = 1;
        state.table.searchQuery = '';
        el.tableSearchInput.value = '';
        applyFilters();
        showToast('All filters have been reset', 'info');
    });

    el.tableSearchInput.addEventListener('input', (e) => {
        state.table.searchQuery = e.target.value;
        state.table.currentPage = 1;
        applyFilters();
    });

    // ==========================================================================
    // Analytics & KPI Calculations
    // ==========================================================================
    function calculateKPIs() {
        const totalRevenue = state.filteredData.reduce((sum, r) => sum + r.revenue, 0);
        const totalOrders = state.filteredData.length;
        const totalUnits = state.filteredData.reduce((sum, r) => sum + r.unitsSold, 0);
        const aov = totalOrders > 0 ? (totalRevenue / totalOrders) : 0;

        // Render high-level KPI numbers
        el.kpiRevenue.textContent = formatCurrency(totalRevenue);
        el.kpiOrders.textContent = totalOrders.toLocaleString();
        el.kpiUnits.textContent = totalUnits.toLocaleString();
        el.kpiAov.textContent = formatCurrency(aov);

        // Calculate dynamic trend indicators
        calculateAndRenderTrends(totalRevenue, totalOrders, totalUnits, aov);
    }

    function calculateAndRenderTrends(curRev, curOrders, curUnits, curAov) {
        if (state.filteredData.length === 0) {
            setTrendBadge(el.kpiRevenueTrend, 0, 'neutral');
            setTrendBadge(el.kpiOrdersTrend, 0, 'neutral');
            setTrendBadge(el.kpiUnitsTrend, 0, 'neutral');
            setTrendBadge(el.kpiAovTrend, 0, 'neutral');
            return;
        }

        // Split active date range into 2 equal periods to see if sales are trending up/down
        const dates = state.filteredData.map(d => d.date).sort();
        const minTime = new Date(dates[0]).getTime();
        const maxTime = new Date(dates[dates.length - 1]).getTime();
        
        // Midpoint timestamp
        const midTime = minTime + (maxTime - minTime) / 2;
        const midDateString = new Date(midTime).toISOString().split('T')[0];

        // Group into recent and previous periods
        const prevPeriodData = state.filteredData.filter(d => d.date < midDateString);
        const recentPeriodData = state.filteredData.filter(d => d.date >= midDateString);

        const computeStats = (dataList) => {
            const rev = dataList.reduce((sum, r) => sum + r.revenue, 0);
            const ord = dataList.length;
            const units = dataList.reduce((sum, r) => sum + r.unitsSold, 0);
            const a = ord > 0 ? (rev / ord) : 0;
            return { rev, ord, units, aov: a };
        };

        const prevStats = computeStats(prevPeriodData);
        const recentStats = computeStats(recentPeriodData);

        const getPercentChange = (recent, prev) => {
            if (prev === 0) return recent > 0 ? 100 : 0;
            return ((recent - prev) / prev) * 100;
        };

        const revChange = getPercentChange(recentStats.rev, prevStats.rev);
        const ordChange = getPercentChange(recentStats.ord, prevStats.ord);
        const unitsChange = getPercentChange(recentStats.units, prevStats.units);
        const aovChange = getPercentChange(recentStats.aov, prevStats.aov);

        renderTrendWidget(el.kpiRevenueTrend, revChange);
        renderTrendWidget(el.kpiOrdersTrend, ordChange);
        renderTrendWidget(el.kpiUnitsTrend, unitsChange);
        renderTrendWidget(el.kpiAovTrend, aovChange);
    }

    function renderTrendWidget(element, pctChange) {
        const sign = pctChange >= 0 ? '+' : '';
        const rounded = pctChange.toFixed(1);
        
        // Reset classes
        element.className = 'trend-badge';
        
        let iconName = 'minus';
        let statusClass = 'neutral';
        let text = 'Stable';

        if (pctChange > 0.5) {
            statusClass = 'positive';
            iconName = 'trending-up';
            text = `${sign}${rounded}%`;
        } else if (pctChange < -0.5) {
            statusClass = 'negative';
            iconName = 'trending-down';
            text = `${rounded}%`;
        }

        element.classList.add(statusClass);
        element.innerHTML = `
            <i data-lucide="${iconName}"></i>
            <span>${text}</span>
        `;
        lucide.createIcons();
    }

    function setTrendBadge(element, value, status) {
        element.className = `trend-badge ${status}`;
        let icon = 'minus';
        if (status === 'positive') icon = 'trending-up';
        if (status === 'negative') icon = 'trending-down';
        
        element.innerHTML = `
            <i data-lucide="${icon}"></i>
            <span>${value}</span>
        `;
        lucide.createIcons();
    }

    function formatCurrency(num) {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(num);
    }

    // ==========================================================================
    // Visualizations & Chart.js Config
    // ==========================================================================
    function getThemeStyles() {
        const isDark = state.theme === 'dark';
        return {
            textColor: isDark ? '#a1a1aa' : '#52525b',
            gridColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(9, 9, 11, 0.08)',
            tooltipBg: isDark ? '#1f1f23' : '#ffffff',
            tooltipBorder: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(9,9,11,0.1)',
            tooltipColor: isDark ? '#ffffff' : '#09090b',
            accentColors: {
                indigo: '#6366f1',
                purple: '#8b5cf6',
                blue: '#3b82f6',
                gold: '#f59e0b',
                green: '#10b981',
                pink: '#ec4899',
                cyan: '#06b6d4',
                grey: '#71717a'
            }
        };
    }

    function updateChartThemes() {
        if (!state.rawData.length) return;
        
        const style = getThemeStyles();
        
        Object.keys(charts).forEach(key => {
            const chart = charts[key];
            if (!chart) return;
            
            // Update scales
            if (chart.options.scales) {
                Object.keys(chart.options.scales).forEach(scaleKey => {
                    const scale = chart.options.scales[scaleKey];
                    if (scale.grid) scale.grid.color = style.gridColor;
                    if (scale.ticks) scale.ticks.color = style.textColor;
                });
            }
            
            // Update tooltips
            if (chart.options.plugins && chart.options.plugins.tooltip) {
                const tt = chart.options.plugins.tooltip;
                tt.backgroundColor = style.tooltipBg;
                tt.borderColor = style.tooltipBorder;
                tt.titleColor = style.tooltipColor;
                tt.bodyColor = style.textColor;
            }

            // Update legends text
            if (chart.options.plugins && chart.options.plugins.legend && chart.options.plugins.legend.labels) {
                chart.options.plugins.legend.labels.color = style.textColor;
            }
            
            chart.update();
        });
    }

    function renderCharts() {
        const style = getThemeStyles();

        // 1. Chart 1: Revenue Trends (Dual Axis: Revenue Line + Units Bar)
        renderTrendChart(style);

        // 2. Chart 2: Category Breakdown (Doughnut Chart)
        renderCategoryChart(style);

        // 3. Chart 3: Top Selling Products (Horizontal Bar Chart)
        renderProductsChart(style);

        // 4. Chart 4: Region Revenue Breakdown (Vertical Bar Chart)
        renderRegionChart(style);
    }

    function renderTrendChart(style) {
        // Group by Month (YYYY-MM)
        const groups = {};
        state.filteredData.forEach(item => {
            const month = item.date.substring(0, 7); // "YYYY-MM"
            if (!groups[month]) {
                groups[month] = { revenue: 0, units: 0 };
            }
            groups[month].revenue += item.revenue;
            groups[month].units += item.unitsSold;
        });

        // Sort months chronologically
        const months = Object.keys(groups).sort();
        const revenues = months.map(m => groups[m].revenue);
        const units = months.map(m => groups[m].units);

        // Format labels for presentation
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const labels = months.map(m => {
            const parts = m.split('-');
            const yearStr = parts[0];
            const monthIdx = parseInt(parts[1], 10) - 1;
            return `${monthNames[monthIdx]} '${yearStr.substring(2)}`;
        });

        if (charts.trend) {
            charts.trend.destroy();
        }

        const ctx = document.getElementById('trend-chart').getContext('2d');
        charts.trend = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Total Revenue ($)',
                        data: revenues,
                        borderColor: style.accentColors.indigo,
                        backgroundColor: 'rgba(99, 102, 241, 0.1)',
                        borderWidth: 3,
                        fill: true,
                        tension: 0.3,
                        yAxisID: 'y'
                    },
                    {
                        label: 'Units Sold',
                        data: units,
                        type: 'bar',
                        backgroundColor: 'rgba(59, 130, 246, 0.35)',
                        borderColor: style.accentColors.blue,
                        borderWidth: 1,
                        borderRadius: 4,
                        barThickness: 24,
                        yAxisID: 'y1'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false,
                },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { color: style.textColor, font: { family: 'Inter', size: 11 } }
                    },
                    tooltip: {
                        backgroundColor: style.tooltipBg,
                        borderColor: style.tooltipBorder,
                        borderWidth: 1,
                        titleColor: style.tooltipColor,
                        bodyColor: style.textColor,
                        bodyFont: { family: 'Inter' },
                        titleFont: { family: 'Outfit', weight: 'bold' }
                    }
                },
                scales: {
                    x: {
                        grid: { color: style.gridColor },
                        ticks: { color: style.textColor, font: { family: 'Inter', size: 11 } }
                    },
                    y: {
                        type: 'linear',
                        display: true,
                        position: 'left',
                        grid: { color: style.gridColor },
                        ticks: {
                            color: style.textColor,
                            font: { family: 'JetBrains Mono', size: 10 },
                            callback: (value) => '$' + value.toLocaleString()
                        }
                    },
                    y1: {
                        type: 'linear',
                        display: true,
                        position: 'right',
                        grid: { drawOnChartArea: false }, // Only show left side grids
                        ticks: {
                            color: style.textColor,
                            font: { family: 'JetBrains Mono', size: 10 }
                        }
                    }
                }
            }
        });
    }

    function renderCategoryChart(style) {
        // Sum by Category
        const cats = {};
        state.filteredData.forEach(item => {
            if (!cats[item.category]) cats[item.category] = 0;
            cats[item.category] += item.revenue;
        });

        const sortedCats = Object.keys(cats).sort((a,b) => cats[b] - cats[a]);
        const data = sortedCats.map(c => cats[c]);
        
        // Dynamic colors matching tags
        const colorPalette = [
            style.accentColors.blue,
            style.accentColors.purple,
            style.accentColors.gold,
            style.accentColors.green,
            style.accentColors.pink,
            style.accentColors.cyan,
            style.accentColors.grey
        ];

        if (charts.category) {
            charts.category.destroy();
        }

        const ctx = document.getElementById('category-chart').getContext('2d');
        charts.category = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: sortedCats,
                datasets: [{
                    data: data,
                    backgroundColor: colorPalette.slice(0, sortedCats.length),
                    borderWidth: state.theme === 'dark' ? 2 : 1,
                    borderColor: state.theme === 'dark' ? '#18181b' : '#ffffff',
                    hoverOffset: 12
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            color: style.textColor,
                            boxWidth: 12,
                            padding: 10,
                            font: { family: 'Inter', size: 11 }
                        }
                    },
                    tooltip: {
                        backgroundColor: style.tooltipBg,
                        borderColor: style.tooltipBorder,
                        borderWidth: 1,
                        titleColor: style.tooltipColor,
                        bodyColor: style.textColor,
                        callbacks: {
                            label: (context) => {
                                const val = context.raw;
                                const total = context.dataset.data.reduce((a,b) => a+b, 0);
                                const pct = ((val / total) * 100).toFixed(1);
                                return ` ${context.label}: $${val.toLocaleString()} (${pct}%)`;
                            }
                        }
                    }
                },
                cutout: '68%'
            }
        });
    }

    function renderProductsChart(style) {
        // Aggregate units sold and revenue per product
        const prods = {};
        state.filteredData.forEach(item => {
            if (!prods[item.productName]) {
                prods[item.productName] = { units: 0, revenue: 0 };
            }
            prods[item.productName].units += item.unitsSold;
            prods[item.productName].revenue += item.revenue;
        });

        // Top 5 products by Revenue
        const top5Names = Object.keys(prods)
            .sort((a,b) => prods[b].revenue - prods[a].revenue)
            .slice(0, 5);
        
        const revenues = top5Names.map(name => prods[name].revenue);

        if (charts.products) {
            charts.products.destroy();
        }

        const ctx = document.getElementById('products-chart').getContext('2d');
        charts.products = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: top5Names,
                datasets: [{
                    label: 'Revenue Generated ($)',
                    data: revenues,
                    backgroundColor: 'rgba(245, 158, 11, 0.7)',
                    borderColor: style.accentColors.gold,
                    borderWidth: 1.5,
                    borderRadius: 4,
                    barThickness: 18
                }]
            },
            options: {
                indexAxis: 'y', // Horizontal layout
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: style.tooltipBg,
                        borderColor: style.tooltipBorder,
                        borderWidth: 1,
                        titleColor: style.tooltipColor,
                        bodyColor: style.textColor
                    }
                },
                scales: {
                    x: {
                        grid: { color: style.gridColor },
                        ticks: {
                            color: style.textColor,
                            font: { family: 'JetBrains Mono', size: 10 },
                            callback: (value) => '$' + value.toLocaleString()
                        }
                    },
                    y: {
                        grid: { display: false },
                        ticks: {
                            color: style.textColor,
                            font: { family: 'Inter', size: 11 }
                        }
                    }
                }
            }
        });
    }

    function renderRegionChart(style) {
        // Aggregate Revenue by Region
        const regions = {};
        state.filteredData.forEach(item => {
            if (!regions[item.region]) regions[item.region] = 0;
            regions[item.region] += item.revenue;
        });

        const sortedRegions = Object.keys(regions).sort();
        const revenues = sortedRegions.map(r => regions[r]);

        if (charts.region) {
            charts.region.destroy();
        }

        const ctx = document.getElementById('region-chart').getContext('2d');
        charts.region = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: sortedRegions,
                datasets: [{
                    label: 'Revenue by Region ($)',
                    data: revenues,
                    backgroundColor: 'rgba(16, 185, 129, 0.7)',
                    borderColor: style.accentColors.green,
                    borderWidth: 1.5,
                    borderRadius: 4,
                    barThickness: 32
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: style.tooltipBg,
                        borderColor: style.tooltipBorder,
                        borderWidth: 1,
                        titleColor: style.tooltipColor,
                        bodyColor: style.textColor
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: style.textColor, font: { family: 'Inter', size: 11 } }
                    },
                    y: {
                        grid: { color: style.gridColor },
                        ticks: {
                            color: style.textColor,
                            font: { family: 'JetBrains Mono', size: 10 },
                            callback: (value) => '$' + value.toLocaleString()
                        }
                    }
                }
            }
        });
    }

    // ==========================================================================
    // Table Rendering, Search, Sorting, and Pagination
    // ==========================================================================
    function sortFilteredData() {
        const col = state.table.sortColumn;
        const dir = state.table.sortDirection === 'asc' ? 1 : -1;

        state.filteredData.sort((a, b) => {
            let valA, valB;
            
            // Map column names to properties
            if (col === 'Order ID') { valA = a.orderId; valB = b.orderId; }
            else if (col === 'Date') { valA = a.date; valB = b.date; }
            else if (col === 'Customer Name') { valA = a.customerName.toLowerCase(); valB = b.customerName.toLowerCase(); }
            else if (col === 'Product Name') { valA = a.productName.toLowerCase(); valB = b.productName.toLowerCase(); }
            else if (col === 'Category') { valA = a.category.toLowerCase(); valB = b.category.toLowerCase(); }
            else if (col === 'Revenue') { valA = a.revenue; valB = b.revenue; }
            else if (col === 'Units Sold') { valA = a.unitsSold; valB = b.unitsSold; }
            else if (col === 'Region') { valA = a.region.toLowerCase(); valB = b.region.toLowerCase(); }
            else if (col === 'Payment Method') { valA = a.paymentMethod.toLowerCase(); valB = b.paymentMethod.toLowerCase(); }
            
            if (valA < valB) return -1 * dir;
            if (valA > valB) return 1 * dir;
            return 0;
        });
    }

    function renderTable() {
        const start = (state.table.currentPage - 1) * state.table.pageSize;
        const end = Math.min(start + state.table.pageSize, state.filteredData.length);
        const pageData = state.filteredData.slice(start, end);

        // Render Table Body
        el.salesTableBody.innerHTML = '';
        if (pageData.length === 0) {
            el.salesTableBody.innerHTML = `
                <tr>
                    <td colspan="9" style="text-align: center; color: var(--text-muted); padding: 40px 0;">
                        No matching records found in this dataset.
                    </td>
                </tr>
            `;
            el.tablePageInfo.textContent = 'Showing 0 to 0 of 0 entries';
            el.prevPageBtn.disabled = true;
            el.nextPageBtn.disabled = true;
            return;
        }

        pageData.forEach(row => {
            // Category Badge Class Mapping
            let catClass = 'badge cat-other';
            const cat = row.category.toLowerCase();
            if (cat.includes('electronics')) catClass = 'badge cat-electronics';
            else if (cat.includes('apparel') || cat.includes('cloth')) catClass = 'badge cat-apparel';
            else if (cat.includes('home') || cat.includes('kitchen')) catClass = 'badge cat-home';
            else if (cat.includes('book')) catClass = 'badge cat-books';
            else if (cat.includes('toy') || cat.includes('hobby')) catClass = 'badge cat-toys';

            // Region Badge Class Mapping
            let regClass = 'badge reg-east';
            const reg = row.region.toLowerCase();
            if (reg.includes('north')) regClass = 'badge reg-north';
            else if (reg.includes('south')) regClass = 'badge reg-south';
            else if (reg.includes('west')) regClass = 'badge reg-west';

            // Date Formatting
            const dateStr = new Date(row.date).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
            });

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${row.orderId}</td>
                <td>${dateStr}</td>
                <td>${row.customerName}</td>
                <td>${row.productName}</td>
                <td><span class="${catClass}">${row.category}</span></td>
                <td>$${row.revenue.toFixed(2)}</td>
                <td>${row.unitsSold}</td>
                <td><span class="${regClass}">${row.region}</span></td>
                <td>${row.paymentMethod}</td>
            `;
            el.salesTableBody.appendChild(tr);
        });

        // Pagination Labels
        el.tablePageInfo.textContent = `Showing ${start + 1} to ${end} of ${state.filteredData.length} entries`;
        el.prevPageBtn.disabled = state.table.currentPage === 1;
        el.nextPageBtn.disabled = end >= state.filteredData.length;
    }

    // Pagination Events
    el.prevPageBtn.addEventListener('click', () => {
        if (state.table.currentPage > 1) {
            state.table.currentPage--;
            renderTable();
        }
    });

    el.nextPageBtn.addEventListener('click', () => {
        const maxPage = Math.ceil(state.filteredData.length / state.table.pageSize);
        if (state.table.currentPage < maxPage) {
            state.table.currentPage++;
            renderTable();
        }
    });

    // Column Headers Sort Events
    el.tableHeaders.forEach(th => {
        th.addEventListener('click', () => {
            const colName = th.getAttribute('data-column');
            
            // Toggle directions
            if (state.table.sortColumn === colName) {
                state.table.sortDirection = state.table.sortDirection === 'asc' ? 'desc' : 'asc';
            } else {
                state.table.sortColumn = colName;
                state.table.sortDirection = 'asc';
            }

            // Sync Header UI classes
            el.tableHeaders.forEach(header => {
                header.classList.remove('sorted-asc', 'sorted-desc');
                const icon = header.querySelector('.sort-icon');
                if (icon) icon.setAttribute('data-lucide', 'chevrons-up-down');
            });

            th.classList.add(state.table.sortDirection === 'asc' ? 'sorted-asc' : 'sorted-desc');
            const icon = th.querySelector('.sort-icon');
            if (icon) {
                icon.setAttribute('data-lucide', state.table.sortDirection === 'asc' ? 'chevron-up' : 'chevron-down');
            }

            lucide.createIcons();
            
            state.table.currentPage = 1;
            applyFilters();
        });
    });

    // ==========================================================================
    // Export Data (Export to CSV)
    // ==========================================================================
    function exportToCSV() {
        if (state.filteredData.length === 0) {
            showToast('No filtered data available to export!', 'error');
            return;
        }

        const headers = ['Order ID', 'Date', 'Customer Name', 'Product Name', 'Category', 'Revenue', 'Units Sold', 'Region', 'Payment Method'];
        const csvRows = [headers.join(',')];

        state.filteredData.forEach(row => {
            const values = [
                `"${row.orderId}"`,
                `"${row.date}"`,
                `"${row.customerName.replace(/"/g, '""')}"`,
                `"${row.productName.replace(/"/g, '""')}"`,
                `"${row.category}"`,
                row.revenue.toFixed(2),
                row.unitsSold,
                `"${row.region}"`,
                `"${row.paymentMethod}"`
            ];
            csvRows.push(values.join(','));
        });

        const csvContent = "data:text/csv;charset=utf-8," + csvRows.join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `sales_analytics_export_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('Exported CSV of filtered transactions successfully!', 'success');
    }

    el.exportCsvBtn.addEventListener('click', exportToCSV);

    // ==========================================================================
    // File Ingestion Event Listeners
    // ==========================================================================
    
    // File upload change handler
    el.fileUploadInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) handleFileImport(file);
    });

    function handleFileImport(file) {
        const name = file.name.toLowerCase();
        if (name.endsWith('.csv')) {
            const reader = new FileReader();
            reader.onload = function(e) {
                try {
                    processRawCSV(e.target.result);
                    showToast(`Successfully imported ${state.rawData.length} records from CSV`, 'success');
                } catch (err) {
                    console.error(err);
                    showToast('Failed to parse CSV file. Ensure format is valid.', 'error');
                }
            };
            reader.readAsText(file);
        } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
            parseExcel(file);
        } else {
            showToast('Unsupported file type. Please upload a .csv or .xlsx file.', 'error');
        }
    }

    // Drag and Drop Zone Interaction
    el.dragDropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        el.dragDropZone.classList.add('drag-over');
    });

    el.dragDropZone.addEventListener('dragleave', () => {
        el.dragDropZone.classList.remove('drag-over');
    });

    el.dragDropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        el.dragDropZone.classList.remove('drag-over');
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFileImport(files[0]);
        }
    });

    // Sample Data Buttons click handler
    el.sampleDataBtn.addEventListener('click', loadSampleData);
    el.welcomeSampleBtn.addEventListener('click', loadSampleData);

    // Initialize application settings
    initTheme();
});
