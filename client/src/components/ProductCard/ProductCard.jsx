import { formatCurrency } from "../../utils/formatCurrency";
import "./ProductCard.scss";


function ProductCard({ product, onEdit, onDelete, isDeleting = false }) {
    const getStockStatus = () => {
        const stock = Number(product.stock ?? 0);
        const threshold = Number(product.lowStockThreshold ?? 5);

        if (stock === 0) {
            return {
                text: "Out of Stock",
                className: "out-of-stock",
                icon: "🔴",
            };
        }

        if (stock <= threshold) {
            return {
                text: "Low Stock",
                className: "low-stock",
                icon: "🟡",
            };
        }

        return {
            text: "In Stock",
            className: "in-stock",
            icon: "🟢",
        };
    };

    // FormData sends arrays/objects as JSON strings. Accept both API formats.
    const parseList = (value) => {
        if (Array.isArray(value)) return value;

        if (typeof value === "string" && value.trim()) {
            try {
                const parsed = JSON.parse(value);
                return Array.isArray(parsed) ? parsed : [];
            } catch {
                return value.split(",").map((item) => item.trim()).filter(Boolean);
            }
        }

        return [];
    };

    const parseObject = (value) => {
        if (value && typeof value === "object" && !Array.isArray(value)) return value;
        if (typeof value === "string" && value.trim()) {
            try {
                const parsed = JSON.parse(value);
                return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
            } catch {
                return {};
            }
        }
        return {};
    };

    const parseBoolean = (value) =>
        value === true || value === 1 || value === "1" || value === "true";

    const formatPrice = (value) => {
        if (value === undefined || value === null || value === "") {
            return "—";
        }

        return formatCurrency(value);
    };

    const displayValue = (value) => {
        return value !== undefined && value !== null && value !== ""
            ? value
            : "—";
    };

    const stockStatus = getStockStatus();

    // Categories
    const parsedCategoryPath = parseList(product.categoryPath);
    const categoryPath =
        parsedCategoryPath.length > 0
            ? parsedCategoryPath
            : product.category
                ? [product.category]
                : [];

    const mainCategory = categoryPath[0] || "Uncategorized";

    const subCategory =
        categoryPath.length > 1
            ? categoryPath[categoryPath.length - 1]
            : product.subCategory || "";

    // Product variants
    const sizes = parseList(product.sizes);
    const colors = parseList(product.colors);
    const tags = parseList(product.tags);

    // Images
    const images =
        Array.isArray(product.images) && product.images.length > 0
            ? product.images
            : product.image
                ? [product.image]
                : [];

    const getProductImageSource = (entry) => {
        if (!entry) return "";

        const rawValue =
            typeof entry === "string"
                ? entry
                : typeof entry === "object"
                    ? entry.url ||
                    entry.path ||
                    entry.filename ||
                    entry.secure_url ||
                    entry.src ||
                    entry.imageUrl ||
                    ""
                    : "";

        if (typeof rawValue !== "string" || !rawValue.trim()) return "";

        const value = rawValue.trim();
        if (/^(https?:|data:|blob:)/i.test(value)) return value;

        const apiUrl = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
        const baseUrl = apiUrl.replace(/\/api$/i, "");
        const path = value.startsWith("/") ? value : `/${value}`;
        return `${baseUrl}${path}`;
    };

    // Shipping dimensions
    const dimensions = parseObject(product.dimensions);

    // Publication
    const publicationStatus =
        product.status ||
        (parseBoolean(product.isActive) ? "published" : "draft");

    const isFeatured = Boolean(
        product.isFeatured ?? product.featured
    );

    const allowBackorders = parseBoolean(product.allowBackorders);

    return (
        <article className="admin-product-card">

            {/* PRODUCT HEADER */}

            <div className="admin-product-card__header">
                <h3>{product.name}</h3>

                <span
                    className={`admin-product-card__status ${stockStatus.className}`}
                >
                    <span aria-hidden="true">{stockStatus.icon}</span>
                    {stockStatus.text}
                </span>
            </div>

            {/* BASIC INFORMATION */}

            <div className="admin-product-card__basic-info">
                <h4 className="admin-product-card__section-heading">Product Information</h4>
                <p className="admin-product-card__section-description">Key details used to identify this product.</p>

                <div>
                    <span className="admin-product-card__label">
                        Brand
                    </span>
                    <strong>{displayValue(product.brand)}</strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        SKU / Product Code
                    </span>
                    <strong>{displayValue(product.sku)}</strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Barcode / EAN
                    </span>
                    <strong>{displayValue(product.barcode)}</strong>
                </div>

            </div>

            {/* SHORT DESCRIPTION */}

            {product.shortDescription && (
                <div className="admin-product-card__description">
                    <span className="admin-product-card__label">
                        Short Description
                    </span>
                    <p>{product.shortDescription}</p>
                </div>
            )}

            {/* FULL DESCRIPTION */}

            <div className="admin-product-card__description">
                <span className="admin-product-card__label">
                    Full Description
                </span>
                <p>{displayValue(product.description)}</p>
            </div>

            {/* PRICING */}

            <div className="admin-product-card__pricing">
                <h4 className="admin-product-card__section-heading">Pricing</h4>
                <p className="admin-product-card__section-description">Selling price, original price and purchase cost.</p>

                <div className="admin-product-card__price">
                    <span className="admin-product-card__label">
                        Selling Price
                    </span>
                    <strong>{formatPrice(product.price)}</strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Original Price
                    </span>
                    <strong>
                        {formatPrice(product.compareAtPrice)}
                    </strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Purchase Cost
                    </span>
                    <strong>
                        {formatPrice(product.costPrice)}
                    </strong>
                </div>

            </div>

            {/* CATEGORIES */}

            <div className="admin-product-card__categories">
                <h4 className="admin-product-card__section-heading">Categories</h4>
                <p className="admin-product-card__section-description">The product’s place in your store’s category structure.</p>

                <div className="admin-product-card__category-info">
                    <span className="admin-product-card__label">
                        Main Category
                    </span>
                    <strong>{mainCategory}</strong>
                </div>

                <div className="admin-product-card__category-path">
                    <span className="admin-product-card__label">
                        Category Path
                    </span>

                    <div className="admin-product-card__breadcrumbs">
                        {categoryPath.length > 0 ? (
                            categoryPath.map((category, index) => (
                                <span
                                    className="admin-product-card__breadcrumb-item"
                                    key={`${category}-${index}`}
                                >
                                    <span
                                        className={
                                            index === categoryPath.length - 1
                                                ? "current"
                                                : ""
                                        }
                                    >
                                        {category}
                                    </span>

                                    {index < categoryPath.length - 1 && (
                                        <span
                                            className="separator"
                                            aria-hidden="true"
                                        >
                                            →
                                        </span>
                                    )}
                                </span>
                            ))
                        ) : (
                            <span>Uncategorized</span>
                        )}
                    </div>
                </div>

                {subCategory && (
                    <div className="admin-product-card__category-info">
                        <span className="admin-product-card__label">
                            Subcategory
                        </span>
                        <strong>{subCategory}</strong>
                    </div>
                )}

            </div>

            {/* TAGS */}

            <div className="admin-product-card__tags">
                <h4 className="admin-product-card__section-heading">Product Tags</h4>
                <p className="admin-product-card__section-description">Keywords associated with this product.</p>

                <div className="admin-product-card__tag-list">
                    {tags.length > 0 ? (
                        tags.map((tag, index) => (
                            <span key={`${tag}-${index}`}>
                                {tag}
                            </span>
                        ))
                    ) : (
                        <span>—</span>
                    )}
                </div>
            </div>

            {/* SIZE AND COLOUR VARIANTS */}

            <div className="admin-product-card__variants">
                <h4 className="admin-product-card__section-heading">Product Variants</h4>
                <p className="admin-product-card__section-description">Available sizes, colours, material and fit.</p>

                <div>
                    <span className="admin-product-card__label">
                        Available Sizes
                    </span>

                    <div className="admin-product-card__variant-list">
                        {sizes.length > 0
                            ? sizes.map((size, index) => (
                                <span key={`${size}-${index}`}>
                                    {size}
                                </span>
                            ))
                            : "—"}
                    </div>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Available Colours
                    </span>

                    <div className="admin-product-card__variant-list">
                        {colors.length > 0
                            ? colors.map((color, index) => (
                                <span key={`${color}-${index}`}>
                                    {color}
                                </span>
                            ))
                            : "—"}
                    </div>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Material
                    </span>
                    <strong>{displayValue(product.material)}</strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Fit / Style
                    </span>
                    <strong>{displayValue(product.fit)}</strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Target Group
                    </span>
                    <strong>{displayValue(product.targetGroup)}</strong>
                </div>

            </div>

            {/* STOCK INFORMATION */}

            <div className="admin-product-card__stock">
                <div className="admin-product-card__stock-heading-row">
                    <h4 className="admin-product-card__section-heading admin-product-card__stock-heading">Stock &amp; Inventory</h4>
                    <span
                        className={`admin-product-card__status ${stockStatus.className}`}
                    >
                        <span aria-hidden="true">{stockStatus.icon}</span>
                        {stockStatus.text}
                    </span>
                </div>
                <p className="admin-product-card__section-description product-card__stock-description">Current quantity, low-stock threshold and backorder setting.</p>

                <div>
                    <span className="admin-product-card__label">
                        Available Stock
                    </span>
                    <strong>{product.stock ?? 0}</strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Low Stock Alert At
                    </span>
                    <strong>{product.lowStockThreshold ?? 5}</strong>
                </div>


                <div>
                    <span className="admin-product-card__label">
                        Allow Backorders
                    </span>
                    <strong>
                        {allowBackorders ? "Yes" : "No"}
                    </strong>
                </div>

            </div>

            {/* PRODUCT GALLERY */}

            <div className="admin-product-card__gallery">

                <h4 className="admin-product-card__section-heading">
                    Product Images ({images.length})
                </h4>
                <p className="admin-product-card__section-description">Product photos, with the first image used as the main image.</p>

                {images.length > 0 ? (
                    <div className="admin-product-card__gallery-grid">
                        {images.map((image, index) => {
                            const imageUrl = getProductImageSource(image);

                            return (
                                <div
                                    className="admin-product-card__gallery-item"
                                    key={`${index}-${typeof image === "string" ? image : image?.id || image?.url || image?.path || "product-image"}`}
                                >
                                    <span className="admin-product-card__gallery-position">
                                        Image {index + 1}
                                        {index === 0 ? " · Main image" : ""}
                                    </span>

                                    <div className="admin-product-card__gallery-preview">
                                        {imageUrl ? (
                                            <img
                                                className="admin-product-card__gallery-image"
                                                src={imageUrl}
                                                alt={`${product.name || "Product"} ${index + 1}`}
                                                loading="lazy"
                                                draggable={false}
                                            />
                                        ) : (
                                            <span className="admin-product-card__gallery-unavailable">
                                                Image unavailable
                                            </span>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <p>No product images available.</p>
                )}

            </div>

            {/* SHIPPING DETAILS */}

            <div className="admin-product-card__shipping">

                <h4 className="admin-product-card__section-heading">Shipping Details</h4>
                <p className="admin-product-card__section-description">Package weight, dimensions and shipping class.</p>

                <div>
                    <span className="admin-product-card__label">
                        Weight
                    </span>
                    <strong>
                        {product.weight !== undefined &&
                            product.weight !== null &&
                            product.weight !== ""
                            ? `${product.weight} g`
                            : "—"}
                    </strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Length
                    </span>
                    <strong>
                        {dimensions.length != null
                            ? `${dimensions.length} cm`
                            : "—"}
                    </strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Width
                    </span>
                    <strong>
                        {dimensions.width != null
                            ? `${dimensions.width} cm`
                            : "—"}
                    </strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Height
                    </span>
                    <strong>
                        {dimensions.height != null
                            ? `${dimensions.height} cm`
                            : "—"}
                    </strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Shipping Class
                    </span>
                    <strong>
                        {displayValue(product.shippingClass)}
                    </strong>
                </div>

            </div>

            {/* SEO AND VISIBILITY */}

            <div className="admin-product-card__seo">

                <h4 className="admin-product-card__section-heading">Search Engine & Visibility</h4>
                <p className="admin-product-card__section-description">Search metadata, featured status and publication visibility.</p>

                <div>
                    <span className="admin-product-card__label">
                        URL Slug
                    </span>
                    <strong>{displayValue(product.slug)}</strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        SEO Title
                    </span>
                    <strong>{displayValue(product.seoTitle)}</strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Meta Description
                    </span>
                    <p>{displayValue(product.metaDescription)}</p>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Featured Product
                    </span>
                    <strong>
                        {isFeatured ? "Yes" : "No"}
                    </strong>
                </div>

                <div>
                    <span className="admin-product-card__label">
                        Publication Status
                    </span>

                    <span
                        className={`admin-product-card__publication-status ${publicationStatus}`}
                    >
                        {publicationStatus === "published"
                            ? "Published"
                            : "Draft"}
                    </span>
                </div>

            </div>

            {/* ACTION BUTTONS */}

            <div className="admin-product-card__actions">

                <button
                    type="button"
                    className="admin-product-card__edit"
                    onClick={onEdit}
                >
                    <span className="admin-product-card__action-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none">
                            <path d="m14 5 5 5M4 20l4.2-.9L19 8.3a2.1 2.1 0 0 0-3-3L5.2 16.1 4 20Z" />
                        </svg>
                    </span>
                    <span className="admin-product-card__action-copy">
                        <strong>Edit Product</strong>
                        <small>Update product information</small>
                    </span>
                    <span className="admin-product-card__action-arrow" aria-hidden="true">→</span>
                </button>

                <button
                    type="button"
                    className={`admin-product-card__delete${isDeleting ? " is-loading" : ""}`}
                    onClick={onDelete}
                    disabled={isDeleting}
                    aria-busy={isDeleting}
                    style={isDeleting ? { opacity: 0.6, cursor: "not-allowed" } : undefined}
                >
                    <span className="admin-product-card__action-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none">
                            <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
                        </svg>
                    </span>
                    <span className="admin-product-card__action-copy">
                        <strong>{isDeleting ? "Deleting…" : "Delete Product"}</strong>
                        <small>
                            {isDeleting
                                ? "Please wait while this product is being deleted"
                                : "Remove this product"}
                        </small>
                    </span>
                    <span className="admin-product-card__action-arrow" aria-hidden="true">→</span>
                </button>

            </div>

        </article>
    );
}

export default ProductCard;