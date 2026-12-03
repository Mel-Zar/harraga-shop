import { useEffect, useLayoutEffect, useMemo, useState, useRef } from "react";

import { useSearchParams } from "react-router-dom";

import ProductForm from "../../components/ProductForm/ProductForm";

import ProductCard from "../../components/ProductCard/ProductCard";

import ProductEdit from "../../components/ProductEdit/ProductEdit";

import {
    createProduct,
    getProducts,
    deleteProduct,
    updateProduct,
} from "../../services/productService";

import { toast } from "react-toastify";

import "./CreateProduct.scss";

function CreateProduct() {
    const [products, setProducts] = useState([]);

    const [editingId, setEditingId] = useState(null);

    // Keep the same product card at the same viewport position when
    // ProductCard is replaced by ProductEdit (and when it switches back).
    const productCardRefs = useRef(new Map());
    const pendingCardPosition = useRef(null);
    // Preserve the exact page position while the product card is replaced
    // by the longer edit form. This prevents browser scroll anchoring from
    // moving the viewport down to the Product Images section.
    const pendingEditScrollPosition = useRef(null);

    const rememberProductCardPosition = (productId) => {
        const cardElement = productCardRefs.current.get(productId);
        if (!cardElement || typeof window === "undefined") return;

        pendingCardPosition.current = {
            productId,
            top: cardElement.getBoundingClientRect().top,
        };
    };

    useLayoutEffect(() => {
        const pending = pendingCardPosition.current;
        if (!pending || typeof window === "undefined") return;

        // When opening the edit form, move the viewport to the top of the
        // selected product card. Keeping the old scrollY would leave the
        // viewport around the lower Product Images section after replacement.
        if (editingId !== null) {
            const targetTop = Math.max(
                0,
                window.scrollY + pending.top - 20,
            );

            // Temporarily override the global smooth-scroll rule so this
            // correction happens immediately rather than animating.
            const previousScrollBehavior = document.documentElement.style.scrollBehavior;
            document.documentElement.style.scrollBehavior = "auto";

            window.scrollTo({
                top: targetTop,
                left: window.scrollX,
                behavior: "auto",
            });

            document.documentElement.style.scrollBehavior = previousScrollBehavior;

            // Recheck after layout/paint in case the browser adjusts the page.
            const frameId = window.requestAnimationFrame(() => {
                const currentCard = productCardRefs.current.get(pending.productId);

                if (currentCard) {
                    const currentTop = currentCard.getBoundingClientRect().top;
                    const correction = currentTop - 20;

                    if (Math.abs(correction) > 2) {
                        const previousBehavior = document.documentElement.style.scrollBehavior;
                        document.documentElement.style.scrollBehavior = "auto";

                        window.scrollTo({
                            top: Math.max(0, window.scrollY + correction),
                            left: window.scrollX,
                            behavior: "auto",
                        });

                        document.documentElement.style.scrollBehavior = previousBehavior;
                    }
                }

                pendingCardPosition.current = null;
                pendingEditScrollPosition.current = null;
            });

            return () => window.cancelAnimationFrame(frameId);
        }

        const cardElement = productCardRefs.current.get(pending.productId);
        if (!cardElement) {
            pendingCardPosition.current = null;
            return;
        }

        // When Cancel or Save closes the edit form, keep the same product
        // card at the top of the viewport instead of restoring the old
        // scrollY (which can land lower down after the shorter card returns).
        const restoreProductCardTop = () => {
            const currentCard = productCardRefs.current.get(pending.productId);
            if (!currentCard) return;

            const currentTop = currentCard.getBoundingClientRect().top;
            const difference = currentTop - 20;

            if (Math.abs(difference) > 2) {
                const previousBehavior = document.documentElement.style.scrollBehavior;
                document.documentElement.style.scrollBehavior = "auto";

                window.scrollTo({
                    top: Math.max(0, window.scrollY + difference),
                    left: window.scrollX,
                    behavior: "auto",
                });

                document.documentElement.style.scrollBehavior = previousBehavior;
            }
        };

        restoreProductCardTop();

        // Recheck after the browser finishes replacing the edit form with
        // the product card, so browser scroll anchoring cannot leave it lower.
        const frameId = window.requestAnimationFrame(() => {
            restoreProductCardTop();
            pendingCardPosition.current = null;
            pendingEditScrollPosition.current = null;
        });

        return () => window.cancelAnimationFrame(frameId);
    }, [editingId, products]);

    const [loading, setLoading] = useState(true);

    const [loadError, setLoadError] = useState("");

    // Prevent duplicate save/delete requests immediately, before React re-renders.
    const saveInProgressRef = useRef(new Set());
    const deleteInProgressRef = useRef(new Set());
    const deleteStartedRef = useRef(new Set());

    // Track deleting products so each card can show its own loading state.
    const [deletingProductIds, setDeletingProductIds] = useState(() => new Set());

    // =========================

    // SEARCH

    // =========================

    const [search, setSearch] = useState("");

    // Show pagination only when the product list is longer than one page.
    const PRODUCTS_PER_PAGE = 10;
    const [currentPage, setCurrentPage] = useState(1);

    // =========================

    // URL SEARCH PARAMS

    // =========================

    const [searchParams, setSearchParams] = useSearchParams();

    // =========================

    // GET PRODUCTS

    // =========================

    useEffect(() => {
        fetchProducts();
    }, []);

    // =========================

    // OPEN PRODUCT FROM URL

    // =========================

    useEffect(() => {
        const editId = searchParams.get("edit");

        // Om det inte finns ?edit=

        // ska vi inte redigera någon produkt

        if (!editId) {
            setEditingId(null);

            return;
        }

        // Vänta tills produkterna har laddats

        if (loading) {
            return;
        }

        // Leta efter produkten

        const productExists = products.some((product) => product._id === editId);

        if (productExists) {
            const productIndex = products.findIndex((product) => product._id === editId);
            if (productIndex >= 0) {
                setCurrentPage(Math.floor(productIndex / PRODUCTS_PER_PAGE) + 1);
            }
            setEditingId(editId);
        } else {
            // Om produkten inte finns

            setEditingId(null);

            // Ta bort felaktigt edit-id från URL

            setSearchParams({}, { preventScrollReset: true });
        }
    }, [searchParams, products, loading, setSearchParams]);

    // =========================

    // FETCH PRODUCTS

    // =========================

    const fetchProducts = async () => {
        try {
            setLoading(true);
            setLoadError("");

            const data = await getProducts();


            setProducts(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error(
                "GET PRODUCTS ERROR:",

                error,
            );

            const message =
                error.response?.data?.message ||
                error.message ||
                "Failed to load products.";

            // The page already renders this error inline with a Try again button.
            // Avoid showing the same load failure twice (inline + toast).
            setLoadError(message);
        } finally {
            setLoading(false);
        }
    };

    // =========================

    // SEARCH PRODUCTS

    // =========================

    const filteredProducts = useMemo(() => {
        const text = search

            .toLowerCase()

            .trim();

        if (!text) {
            return products;
        }

        return products.filter(
            (product) =>
                product.name

                    ?.toLowerCase()

                    .includes(text) ||
                product.category

                    ?.toLowerCase()

                    .includes(text) ||
                product.description

                    ?.toLowerCase()

                    .includes(text),
        );
    }, [products, search]);

    const totalPages = Math.max(
        1,
        Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE),
    );

    const paginatedProducts = useMemo(() => {
        const startIndex = (currentPage - 1) * PRODUCTS_PER_PAGE;
        return filteredProducts.slice(startIndex, startIndex + PRODUCTS_PER_PAGE);
    }, [filteredProducts, currentPage]);

    const visiblePageNumbers = useMemo(() => {
        const startPage = Math.max(1, currentPage - 2);
        const endPage = Math.min(totalPages, currentPage + 2);

        return Array.from(
            { length: endPage - startPage + 1 },
            (_, index) => startPage + index,
        );
    }, [currentPage, totalPages]);

    // Keep the current page valid if products are searched for or deleted.
    useEffect(() => {
        setCurrentPage((previousPage) => Math.min(previousPage, totalPages));
    }, [totalPages]);

    // =========================

    // CREATE PRODUCT

    // =========================

    const handleCreate = async (formData) => {
        try {
            const newProduct = await createProduct(formData);

            setProducts((prev) => [newProduct, ...prev]);
            setCurrentPage(1);

            toast.success("Product created successfully!");
        } catch (error) {
            console.error(
                "CREATE PRODUCT ERROR:",

                error,
            );

            toast.error(
                error.response?.data?.message ||
                error.message ||
                "Failed to create product",
            );
        }
    };

    // =========================

    // DELETE PRODUCT

    // =========================

    const handleDelete = (id) => {
        // Avoid opening more than one confirmation for the same product.
        if (deleteInProgressRef.current.has(id)) return;

        deleteInProgressRef.current.add(id);

        const performDelete = async () => {
            // The confirmation action may be clicked only once.
            if (deleteStartedRef.current.has(id)) return;

            deleteStartedRef.current.add(id);
            deleteInProgressRef.current.add(id);

            setDeletingProductIds((previous) => {
                const next = new Set(previous);
                next.add(id);
                return next;
            });

            try {
                await deleteProduct(id);

                setProducts((prev) => prev.filter((product) => product._id !== id));

                // Om produkten som tas bort är den som redigeras
                if (editingId === id) {
                    setEditingId(null);
                    setSearchParams({}, { preventScrollReset: true });
                }

                toast.success("Product deleted successfully!");
            } catch (error) {
                console.error("DELETE PRODUCT ERROR:", error);

                toast.error(
                    error?.response?.data?.message ||
                    error?.message ||
                    "Failed to delete product",
                );
            } finally {
                deleteStartedRef.current.delete(id);
                deleteInProgressRef.current.delete(id);

                setDeletingProductIds((previous) => {
                    const next = new Set(previous);
                    next.delete(id);
                    return next;
                });
            }
        };

        let toastId;

        toastId = toast(
            <div className="harraga-delete-confirmation">
                <div className="harraga-delete-confirmation__message">
                    <p className="harraga-delete-confirmation__title">
                        Are you sure you want to delete this product?
                    </p>
                    <p className="harraga-delete-confirmation__description">
                        This action cannot be undone.
                    </p>
                </div>

                <div className="harraga-delete-confirmation__actions">
                    <button
                        type="button"
                        className="harraga-delete-confirmation__button harraga-delete-confirmation__button--cancel"
                        onClick={() => {
                            if (!deleteStartedRef.current.has(id)) {
                                deleteInProgressRef.current.delete(id);
                            }
                            toast.dismiss(toastId);
                        }}
                    >
                        Cancel
                    </button>

                    <button
                        type="button"
                        className="harraga-delete-confirmation__button harraga-delete-confirmation__button--delete"
                        onClick={() => {
                            if (deleteStartedRef.current.has(id)) return;

                            toast.dismiss(toastId);
                            performDelete();
                        }}
                    >
                        Delete
                    </button>
                </div>
            </div>,
            {
                autoClose: false,
                closeOnClick: false,
                draggable: false,
                type: "default",
                icon: false,
                className: "harraga-toast-confirmation",
                bodyClassName: "harraga-toast-confirmation__body",
                onClose: () => {
                    // Release the lock if the confirmation is closed without
                    // starting the deletion (e.g. using the toast close icon).
                    if (!deleteStartedRef.current.has(id)) {
                        deleteInProgressRef.current.delete(id);
                    }
                },
            },
        );
    };

    // UPDATE PRODUCT

    // =========================

    const handleSave = async (
        productId,
        formData,
    ) => {
        // ProductEdit also disables its submit button and has a synchronous
        // submittingRef guard. This parent-level guard is an extra safeguard.
        if (saveInProgressRef.current.has(productId)) return;

        saveInProgressRef.current.add(productId);
        rememberProductCardPosition(productId);

        try {
            const updatedProduct = await updateProduct(
                productId,
                formData,
            );

            setProducts((prev) =>
                prev.map((product) =>
                    product._id === productId ? updatedProduct : product,
                ),
            );

            setEditingId(null);

            // Ta bort ?edit=... från URL
            setSearchParams({}, { preventScrollReset: true });

            toast.success("Product updated successfully!");
        } catch (error) {
            console.error(
                "UPDATE PRODUCT ERROR:",
                error,
            );

            toast.error(
                error.response?.data?.message ||
                error.message ||
                "Failed to update product",
            );
        } finally {
            saveInProgressRef.current.delete(productId);
        }
    };

    // =========================

    // START EDIT

    // =========================

    const handleEdit = (product) => {
        rememberProductCardPosition(product._id);

        // Save the page position before React replaces ProductCard with
        // ProductEdit. The replacement changes the card's height substantially.
        pendingEditScrollPosition.current = {
            top: window.scrollY,
            left: window.scrollX,
        };

        setEditingId(product._id);

        setSearchParams(
            {
                edit: product._id,
            },
            { preventScrollReset: true },
        );
    };

    // =========================

    // CANCEL EDIT

    // =========================

    const handleCancelEdit = () => {
        if (editingId) rememberProductCardPosition(editingId);

        setEditingId(null);

        // Ta bort ?edit=...

        setSearchParams({}, { preventScrollReset: true });
    };

    // =========================

    // LOADING

    // =========================

    if (loading) {
        return (
            <div
                style={{
                    maxWidth: "1200px",

                    margin: "40px auto",

                    padding: "20px",
                }}
            >
                <h2>Loading products...</h2>
            </div>
        );
    }

    return (
        <div
            className="create-product-page"
            style={{
                width: "100%",

                maxWidth: "1200px",

                minWidth: 0,

                boxSizing: "border-box",

                margin: "40px auto",

                padding: "clamp(10px, 2.5vw, 20px)",
            }}
        >
            {/* =========================



                HEADER



            \========================= */}

            <div
                className="create-product-header"
                style={{
                    marginBottom: "30px",
                }}
            >
                <h1 className="create-product-title">Create Product</h1>

                <p
                    className="create-product-description"
                    style={{
                        color: "#666",
                    }}
                >
                    Create new products or edit existing products.
                </p>
            </div>

            {/* =========================



                CREATE PRODUCT FORM



            \========================= */}

            <ProductForm onSubmit={handleCreate} />

            <hr
                style={{
                    margin: "40px 0",

                    border: "none",

                    borderTop: "1px solid #ddd",
                }}
            />

            {/* =========================



                EXISTING PRODUCTS HEADER



            \========================= */}

            <div
                className="create-product-existing-header"
                style={{
                    display: "flex",

                    justifyContent: "space-between",

                    alignItems: "center",

                    gap: "20px",

                    flexWrap: "wrap",

                    marginBottom: "25px",
                }}
            >
                <div>
                    <h2
                        className="create-product-existing-title"
                        style={{
                            margin: "0 0 6px",
                        }}
                    >
                        Existing Products
                    </h2>

                    <p
                        className="create-product-existing-description"
                        style={{
                            margin: 0,

                            color: "#666",
                        }}
                    >
                        Search for a product to edit or delete it.
                    </p>
                </div>

                <div className="create-product-total">
                    <strong>Total products:</strong> {products.length}
                </div>
            </div>

            {/* =========================



                SEARCH



            \========================= */}

            <div
                className="create-product-search"
                style={{
                    marginBottom: "25px",
                }}
            >
                <label
                    htmlFor="create-product-search-input"
                    className="create-product-search-label"
                >
                    Search products
                </label>
                <input
                    id="create-product-search-input"
                    type="text"
                    placeholder="Search product name, category or description..."
                    value={search}
                    onChange={(event) => {
                        setSearch(event.target.value);
                        setCurrentPage(1);
                    }}
                    style={{
                        width: "100%",

                        maxWidth: "600px",

                        padding: "12px",

                        border: "1px solid #ccc",

                        borderRadius: "8px",

                        fontSize: "16px",

                        boxSizing: "border-box",
                    }}
                />
            </div>

            {/* =========================



                COUNT



            \========================= */}

            <p className="create-product-count">
                Showing <strong>{filteredProducts.length}</strong> of{" "}
                <strong>{products.length}</strong> products
            </p>

            {/* =========================



                EMPTY



            \========================= */}

            {filteredProducts.length === 0 ? (
                <div
                    className="create-product-empty"
                    style={{
                        border: "1px solid #ddd",

                        borderRadius: "10px",

                        padding: "30px",

                        marginTop: "20px",
                    }}
                >
                    {loadError ? (
                        <>
                            <h3>Could not load products.</h3>

                            <p>{loadError}</p>

                            <button
                                type="button"
                                onClick={fetchProducts}
                                disabled={loading}
                            >
                                {loading ? "Loading..." : "Try again"}
                            </button>
                        </>
                    ) : (
                        <>
                            <h3>No products found.</h3>

                            <p>
                                {products.length === 0
                                    ? "You have not created any products yet."
                                    : "Try another search."}
                            </p>
                        </>
                    )}
                </div>
            ) : (
                /* =========================
        
        
        
                           PRODUCTS
        
        
        
                        \========================= */

                <div
                    className="create-product-list"
                    style={{
                        display: "grid",

                        gridTemplateColumns: "minmax(0, 1fr)",

                        width: "100%",

                        minWidth: 0,

                        gap: "15px",
                    }}
                >
                    {paginatedProducts.map((product) => {
                        const isEditing = editingId === product._id;

                        return (
                            <div
                                key={product._id}
                                ref={(element) => {
                                    if (element) {
                                        productCardRefs.current.set(product._id, element);
                                    } else {
                                        productCardRefs.current.delete(product._id);
                                    }
                                }}
                                className="create-product-item"
                                style={{
                                    width: "100%",

                                    maxWidth: "100%",

                                    minWidth: 0,

                                    boxSizing: "border-box",

                                    overflow: "hidden",

                                    overflowAnchor: "none",

                                    border: "none",

                                    padding: "15px",

                                    marginBottom: "15px",

                                    borderRadius: "8px",

                                    background: "transparent",
                                }}
                            >
                                {/* =========================



                                        EDIT PRODUCT



                                    \========================= */}

                                {isEditing ? (
                                    <ProductEdit
                                        product={product}
                                        onSave={handleSave}
                                        onCancel={handleCancelEdit}
                                    />
                                ) : (
                                    /* =========================
                  
                  
                  
                                                              PRODUCT CARD
                  
                  
                  
                                                          \========================= */

                                    <ProductCard
                                        product={product}
                                        onEdit={() => handleEdit(product)}
                                        onDelete={() => handleDelete(product._id)}
                                        isDeleting={deletingProductIds.has(product._id)}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {filteredProducts.length > PRODUCTS_PER_PAGE && (
                <nav
                    className="create-product-pagination"
                    aria-label="Product list pagination"
                >
                    <button
                        type="button"
                        className="create-product-pagination-button"
                        onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                        disabled={currentPage === 1}
                        aria-label="Previous page"
                    >
                        Previous
                    </button>

                    <div className="create-product-pagination-pages">
                        {visiblePageNumbers.map((pageNumber) => (
                            <button
                                key={pageNumber}
                                type="button"
                                className={`create-product-pagination-button ${currentPage === pageNumber ? "is-active" : ""
                                    }`}
                                onClick={() => setCurrentPage(pageNumber)}
                                aria-current={currentPage === pageNumber ? "page" : undefined}
                                aria-label={`Go to page ${pageNumber}`}
                            >
                                {pageNumber}
                            </button>
                        ))}
                    </div>

                    <span className="create-product-pagination-status">
                        Page {currentPage} of {totalPages}
                    </span>

                    <button
                        type="button"
                        className="create-product-pagination-button"
                        onClick={() =>
                            setCurrentPage((page) => Math.min(totalPages, page + 1))
                        }
                        disabled={currentPage === totalPages}
                        aria-label="Next page"
                    >
                        Next
                    </button>
                </nav>
            )}
        </div>
    );
}

export default CreateProduct;